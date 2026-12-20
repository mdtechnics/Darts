"use strict";

(function (root) {
  const SECTORS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  const CALIBRATION_TARGETS = [
    { x: 0.5, y: 0 },
    { x: 1, y: 0.5 },
    { x: 0.5, y: 1 },
    { x: 0, y: 0.5 }
  ];

  function solveLinearSystem(matrix, values) {
    const size = values.length;
    const rows = matrix.map((row, index) => [...row, values[index]]);

    for (let column = 0; column < size; column++) {
      let pivot = column;
      for (let row = column + 1; row < size; row++) {
        if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
      }
      if (Math.abs(rows[pivot][column]) < 1e-12) throw new RangeError("De kalibratiepunten liggen niet goed uit elkaar.");
      [rows[column], rows[pivot]] = [rows[pivot], rows[column]];
      const divisor = rows[column][column];
      for (let item = column; item <= size; item++) rows[column][item] /= divisor;
      for (let row = 0; row < size; row++) {
        if (row === column) continue;
        const factor = rows[row][column];
        for (let item = column; item <= size; item++) rows[row][item] -= factor * rows[column][item];
      }
    }

    return rows.map(row => row[size]);
  }

  function invertMatrix(matrix) {
    const [a, b, c, d, e, f, g, h, i] = matrix;
    const determinant = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g);
    if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
      throw new RangeError("De kalibratie levert geen bruikbare perspectiefcorrectie op.");
    }
    return [
      e * i - f * h, c * h - b * i, b * f - c * e,
      f * g - d * i, a * i - c * g, c * d - a * f,
      d * h - e * g, b * g - a * h, a * e - b * d
    ].map(value => value / determinant);
  }

  function transformPoint(matrix, x, y) {
    const denominator = matrix[6] * x + matrix[7] * y + matrix[8];
    if (!Number.isFinite(denominator) || Math.abs(denominator) < 1e-10) return null;
    const transformed = {
      x: (matrix[0] * x + matrix[1] * y + matrix[2]) / denominator,
      y: (matrix[3] * x + matrix[4] * y + matrix[5]) / denominator
    };
    return Number.isFinite(transformed.x) && Number.isFinite(transformed.y) ? transformed : null;
  }

  function createCalibration(points) {
    if (!Array.isArray(points) || points.length !== 4 ||
        points.some(point => !point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
          point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1)) {
      throw new TypeError("Tik de vier kalibratiepunten op het bord aan.");
    }

    const crosses = points.map((point, index) => {
      const next = points[(index + 1) % points.length];
      const after = points[(index + 2) % points.length];
      return (next.x - point.x) * (after.y - next.y) - (next.y - point.y) * (after.x - next.x);
    });
    if (crosses.some(value => Math.abs(value) < 1e-5) ||
        !crosses.every(value => Math.sign(value) === Math.sign(crosses[0]))) {
      throw new RangeError("De vier punten moeten in volgorde rond de buitenrand van het bord liggen.");
    }

    const area = Math.abs(points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0)) / 2;
    if (area < 0.001) throw new RangeError("Het bord lijkt te klein in beeld. Ga dichterbij en probeer opnieuw.");

    const matrix = [];
    const values = [];
    for (let index = 0; index < points.length; index++) {
      const { x, y } = points[index];
      const target = CALIBRATION_TARGETS[index];
      matrix.push([x, y, 1, 0, 0, 0, -target.x * x, -target.x * y]);
      values.push(target.x);
      matrix.push([0, 0, 0, x, y, 1, -target.y * x, -target.y * y]);
      values.push(target.y);
    }
    const homography = [...solveLinearSystem(matrix, values), 1];
    const inverseHomography = invertMatrix(homography);
    const imageCenter = transformPoint(inverseHomography, 0.5, 0.5);
    const center = imageCenter && transformPoint(homography, imageCenter.x, imageCenter.y);
    if (!center || Math.hypot(center.x - 0.5, center.y - 0.5) > 0.02) {
      throw new RangeError("De perspectiefcorrectie is niet stabiel. Tik de vier punten opnieuw aan.");
    }

    return {
      version: 2,
      points: points.map(point => ({ x: point.x, y: point.y })),
      homography,
      inverseHomography
    };
  }

  function normalizedBoardPoint(calibration, x, y) {
    if (calibration && Array.isArray(calibration.homography)) {
      return transformPoint(calibration.homography, x, y);
    }
    return null;
  }

  function boardRadius(calibration, x, y, width, height) {
    const normalized = normalizedBoardPoint(calibration, x / width, y / height);
    if (normalized) return Math.hypot(normalized.x - 0.5, normalized.y - 0.5) / 0.5;
    const centerX = calibration.centerX * width;
    const centerY = calibration.centerY * height;
    const radius = calibration.radiusFraction * Math.min(width, height);
    return radius > 0 ? Math.hypot(x - centerX, y - centerY) / radius : Infinity;
  }

  function boardBounds(calibration, width, height) {
    if (Array.isArray(calibration.homography) && Array.isArray(calibration.inverseHomography)) {
      const corners = [[0, 0], [1, 0], [1, 1], [0, 1]]
        .map(([x, y]) => transformPoint(calibration.inverseHomography, x, y));
      if (corners.every(Boolean)) {
        return {
          left: Math.max(0, Math.floor(Math.min(...corners.map(point => point.x * width)))),
          top: Math.max(0, Math.floor(Math.min(...corners.map(point => point.y * height)))),
          right: Math.min(width - 1, Math.ceil(Math.max(...corners.map(point => point.x * width)))),
          bottom: Math.min(height - 1, Math.ceil(Math.max(...corners.map(point => point.y * height))))
        };
      }
    }
    const centerX = calibration.centerX * width;
    const centerY = calibration.centerY * height;
    const radius = calibration.radiusFraction * Math.min(width, height) * 1.05;
    return {
      left: Math.max(0, Math.floor(centerX - radius)),
      top: Math.max(0, Math.floor(centerY - radius)),
      right: Math.min(width - 1, Math.ceil(centerX + radius)),
      bottom: Math.min(height - 1, Math.ceil(centerY + radius))
    };
  }

  function scorePoint(calibration, xFraction, yFraction) {
    if (!calibration || !Number.isFinite(xFraction) || !Number.isFinite(yFraction)) {
      throw new TypeError("A valid camera calibration and point are required.");
    }

    if (Array.isArray(calibration.homography)) {
      const mappedPoint = normalizedBoardPoint(calibration, xFraction, yFraction);
      if (!mappedPoint) return { number: 0, multiplier: 1 };
      const dx = mappedPoint.x - 0.5;
      const dy = mappedPoint.y - 0.5;
      const normalizedRadius = Math.hypot(dx, dy) / 0.5;
      if (normalizedRadius > 1) return { number: 0, multiplier: 1 };
      if (normalizedRadius <= 0.0373) return { number: 25, multiplier: 2 };
      if (normalizedRadius <= 0.0935) return { number: 25, multiplier: 1 };

      let angle = Math.atan2(dx, -dy);
      if (angle < 0) angle += Math.PI * 2;
      const sectorIndex = Math.floor((angle + Math.PI / 20) / (Math.PI / 10)) % SECTORS.length;
      const number = SECTORS[sectorIndex];
      if (normalizedRadius <= 0.582) return { number, multiplier: 1 };
      if (normalizedRadius <= 0.629) return { number, multiplier: 3 };
      if (normalizedRadius <= 0.912) return { number, multiplier: 1 };
      return { number, multiplier: 2 };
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
    const pixels = first.data.length / 4;
    const bounds = boardBounds(calibration, width, height);
    let difference = 0;
    let samples = 0;

    for (let y = bounds.top; y <= bounds.bottom; y += 3) {
      for (let x = bounds.left; x <= bounds.right; x += 3) {
        if (boardRadius(calibration, x, y, width, height) > 1.05) continue;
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
    const bounds = boardBounds(calibration, width, height);
    const boardRadiusPixels = Math.min(bounds.right - bounds.left, bounds.bottom - bounds.top) / 2;
    if (boardRadiusPixels < 10) return null;
    const raw = new Uint8Array(width * height);
    const expanded = new Uint8Array(width * height);
    let changedPixels = 0;

    for (let y = bounds.top; y <= bounds.bottom; y++) {
      for (let x = bounds.left; x <= bounds.right; x++) {
        if (boardRadius(calibration, x, y, width, height) > 1.04) continue;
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
      if (elongation < 1.5) continue;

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
      if (length < Math.max(4, boardRadiusPixels * 0.06) || !minimumPoint || !maximumPoint) continue;

      const minimumRadius = boardRadius(calibration, minimumPoint.x, minimumPoint.y, width, height);
      const maximumRadius = boardRadius(calibration, maximumPoint.x, maximumPoint.y, width, height);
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

  root.DartsCamera = Object.freeze({ createCalibration, transformPoint, scorePoint, meanFrameDifference, detectDart });
})(typeof window === "undefined" ? globalThis : window);
