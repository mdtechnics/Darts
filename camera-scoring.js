"use strict";

(function (root) {
  const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];

  function scorePoint(calibration, xFraction, yFraction) {
    if (!calibration || !Number.isFinite(xFraction) || !Number.isFinite(yFraction)) {
      throw new TypeError("A valid camera calibration and point are required.");
    }

    const width = calibration.imageWidth;
    const height = calibration.imageHeight;
    const centerX = calibration.centerX * width;
    const centerY = calibration.centerY * height;
    const pointX = xFraction * width;
    const pointY = yFraction * height;
    const edgeX = calibration.edgeX * width;
    const edgeY = calibration.edgeY * height;
    const radius = Math.hypot(edgeX - centerX, edgeY - centerY);
    if (!(radius > 0)) throw new RangeError("The calibrated board radius must be positive.");

    const dx = pointX - centerX;
    const dy = pointY - centerY;
    const normalizedRadius = Math.hypot(dx, dy) / radius;
    if (normalizedRadius > 1) return { number: 0, multiplier: 1 };
    if (normalizedRadius <= 0.0373) return { number: 25, multiplier: 2 };
    if (normalizedRadius <= 0.0935) return { number: 25, multiplier: 1 };

    const topX = edgeX - centerX;
    const topY = edgeY - centerY;
    let angle = Math.atan2(topX * dy - topY * dx, topX * dx + topY * dy);
    if (angle < 0) angle += Math.PI * 2;
    const sectorIndex = Math.floor((angle + Math.PI / 20) / (Math.PI / 10)) % SECTORS.length;
    const number = SECTORS[sectorIndex];

    if (normalizedRadius <= 0.582) return { number, multiplier: 1 };
    if (normalizedRadius <= 0.629) return { number, multiplier: 3 };
    if (normalizedRadius <= 0.912) return { number, multiplier: 1 };
    return { number, multiplier: 2 };
  }

  function meanFrameDifference(first, second, calibration) {
    if (!first || !second || first.width !== second.width || first.height !== second.height) return Infinity;
    const { width, height } = first;
    const centerX = calibration.centerX * width;
    const centerY = calibration.centerY * height;
    const radius = calibration.radiusFraction * Math.min(width, height);
    const pixels = first.data.length / 4;
    let difference = 0;
    let samples = 0;

    for (let y = 0; y < height; y += 3) {
      for (let x = 0; x < width; x += 3) {
        if (Math.hypot(x - centerX, y - centerY) > radius * 1.05) continue;
        const offset = (y * width + x) * 4;
        difference += Math.abs(first.data[offset] - second.data[offset]);
        difference += Math.abs(first.data[offset + 1] - second.data[offset + 1]);
        difference += Math.abs(first.data[offset + 2] - second.data[offset + 2]);
        samples++;
      }
    }

    return samples ? difference / (samples * 3) : pixels;
  }

  function detectDart(reference, current, calibration) {
    if (!reference || !current || reference.width !== current.width || reference.height !== current.height) return null;

    const width = current.width;
    const height = current.height;
    const centerX = calibration.centerX * width;
    const centerY = calibration.centerY * height;
    const radius = calibration.radiusFraction * Math.min(width, height);
    const raw = new Uint8Array(width * height);
    const expanded = new Uint8Array(width * height);
    let changedPixels = 0;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (Math.hypot(x - centerX, y - centerY) > radius * 1.04) continue;
        const offset = (y * width + x) * 4;
        const red = current.data[offset] - reference.data[offset];
        const green = current.data[offset + 1] - reference.data[offset + 1];
        const blue = current.data[offset + 2] - reference.data[offset + 2];
        if (red * red + green * green + blue * blue < 42 * 42) continue;

        const pixel = y * width + x;
        raw[pixel] = 1;
        changedPixels++;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nextX = x + dx;
            const nextY = y + dy;
            if (nextX >= 0 && nextX < width && nextY >= 0 && nextY < height) {
              expanded[nextY * width + nextX] = 1;
            }
          }
        }
      }
    }

    if (changedPixels < 7) return null;
    const components = [];
    const queue = new Int32Array(width * height);

    for (let start = 0; start < expanded.length; start++) {
      if (expanded[start] !== 1) continue;
      let head = 0;
      let tail = 0;
      expanded[start] = 2;
      queue[tail++] = start;
      let count = 0;
      let sumX = 0;
      let sumY = 0;
      let sumXX = 0;
      let sumYY = 0;
      let sumXY = 0;
      const componentPoints = [];

      while (head < tail) {
        const pixel = queue[head++];
        const x = pixel % width;
        const y = Math.floor(pixel / width);
        if (raw[pixel]) {
          count++;
          componentPoints.push({ x, y });
          sumX += x;
          sumY += y;
          sumXX += x * x;
          sumYY += y * y;
          sumXY += x * y;
        }
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const nextX = x + dx;
            const nextY = y + dy;
            if (nextX < 0 || nextX >= width || nextY < 0 || nextY >= height) continue;
            const next = nextY * width + nextX;
            if (expanded[next] === 1) {
              expanded[next] = 2;
              queue[tail++] = next;
            }
          }
        }
      }

      if (count < 7) continue;
      const meanX = sumX / count;
      const meanY = sumY / count;
      const covarianceX = sumXX / count - meanX * meanX;
      const covarianceY = sumYY / count - meanY * meanY;
      const covarianceXY = sumXY / count - meanX * meanY;
      const discriminant = Math.sqrt((covarianceX - covarianceY) ** 2 + 4 * covarianceXY ** 2);
      const majorVariance = (covarianceX + covarianceY + discriminant) / 2;
      const minorVariance = Math.max(0.01, (covarianceX + covarianceY - discriminant) / 2);
      const elongation = majorVariance / minorVariance;
      if (elongation < 2.3) continue;

      const angle = 0.5 * Math.atan2(2 * covarianceXY, covarianceX - covarianceY);
      const axisX = Math.cos(angle);
      const axisY = Math.sin(angle);
      let minimumProjection = Infinity;
      let maximumProjection = -Infinity;
      let minimumPoint = null;
      let maximumPoint = null;
      for (const point of componentPoints) {
        const { x, y } = point;
        const projection = (x - meanX) * axisX + (y - meanY) * axisY;
        if (projection < minimumProjection) {
          minimumProjection = projection;
          minimumPoint = { x, y };
        }
        if (projection > maximumProjection) {
          maximumProjection = projection;
          maximumPoint = { x, y };
        }
      }
      const length = maximumProjection - minimumProjection;
      if (length < Math.max(10, radius * 0.14) || !minimumPoint || !maximumPoint) continue;

      const minimumRadius = Math.hypot(minimumPoint.x - centerX, minimumPoint.y - centerY);
      const maximumRadius = Math.hypot(maximumPoint.x - centerX, maximumPoint.y - centerY);
      const tip = minimumRadius <= maximumRadius ? minimumPoint : maximumPoint;
      const candidate = {
        x: tip.x / width,
        y: tip.y / height,
        length,
        elongation,
        changedPixels: count
      };
      candidate.rank = length * Math.min(12, Math.sqrt(elongation)) * Math.sqrt(count);
      components.push(candidate);
    }

    if (!components.length) return null;
    components.sort((first, second) => second.rank - first.rank);
    const { x, y, length, elongation, changedPixels: componentPixels } = components[0];
    return {
      x,
      y,
      length,
      confidence: Math.min(0.96, 0.52 + Math.min(0.2, length / 180) + Math.min(0.2, Math.log2(elongation) / 20)),
      changedPixels: componentPixels
    };
  }

  root.DartsCamera = Object.freeze({ scorePoint, meanFrameDifference, detectDart });
})(typeof window === "undefined" ? globalThis : window);
