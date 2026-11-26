  function strokeBounds(stroke) {
    if (!stroke) return null;

    if (stroke.tool === 'paint') {
      if (stroke.bounds) {
        var b = stroke.bounds;
        var rotation = ((Number(stroke.rotation) || 0) * Math.PI) / 180;
        if (Math.abs(rotation) < 0.0001) {
          return { x: b.x, y: b.y, w: b.w, h: b.h };
        }

        var bcx = b.x + b.w / 2;
        var bcy = b.y + b.h / 2;
        var halfW = b.w / 2;
        var halfH = b.h / 2;
        var cosR = Math.cos(rotation);
        var sinR = Math.sin(rotation);
        var corners = [
          [-halfW, -halfH], [halfW, -halfH], [halfW, halfH], [-halfW, halfH]
        ];
        var minPX = Infinity, minPY = Infinity, maxPX = -Infinity, maxPY = -Infinity;
        for (var c = 0; c < corners.length; c++) {
          var rx = corners[c][0] * cosR - corners[c][1] * sinR;
          var ry = corners[c][0] * sinR + corners[c][1] * cosR;
          minPX = Math.min(minPX, bcx + rx);
          minPY = Math.min(minPY, bcy + ry);
          maxPX = Math.max(maxPX, bcx + rx);
          maxPY = Math.max(maxPY, bcy + ry);
        }
        return { x: minPX, y: minPY, w: maxPX - minPX, h: maxPY - minPY };
      }
      var seed = stroke.points && stroke.points[0];
      if (seed) return { x: seed.x - 20, y: seed.y - 20, w: 40, h: 40 };
      return null;
    }

    if (stroke.tool === 'text' && stroke.points && stroke.points.length) {
      var metrics = measureTextStroke(stroke);
      var origin = stroke.points[0];
      var centerX = origin.x + metrics.width / 2;
      var centerY = origin.y + metrics.height / 2;
      var halfWidth = metrics.width / 2;
      var halfHeight = metrics.height / 2;
      var rotation = ((Number(stroke.rotation) || 0) * Math.PI) / 180;
      var corners = [
        [-halfWidth, -halfHeight],
        [halfWidth, -halfHeight],
        [halfWidth, halfHeight],
        [-halfWidth, halfHeight]
      ];
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (var c = 0; c < corners.length; c++) {
        var rx = corners[c][0] * Math.cos(rotation) - corners[c][1] * Math.sin(rotation);
        var ry = corners[c][0] * Math.sin(rotation) + corners[c][1] * Math.cos(rotation);
        var px = centerX + rx;
        var py = centerY + ry;
        minX = Math.min(minX, px);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, px);
        maxY = Math.max(maxY, py);
      }
      return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    }

    if (!stroke.points || !stroke.points.length) return null;

    var sourcePoints = flattenStrokePoints(stroke);
    var minX2 = Infinity, minY2 = Infinity, maxX2 = -Infinity, maxY2 = -Infinity;
    for (var i = 0; i < sourcePoints.length; i++) {
      var point = sourcePoints[i];
      minX2 = Math.min(minX2, point.x);
      minY2 = Math.min(minY2, point.y);
      maxX2 = Math.max(maxX2, point.x);
      maxY2 = Math.max(maxY2, point.y);
    }

    var pad = Math.max(2, (Number(stroke.size) || 2) / 2);
    for (var w = 0; w < sourcePoints.length; w++) {
      if (Number(sourcePoints[w].width) > pad * 2) {
        pad = Number(sourcePoints[w].width) / 2;
      }
    }
    return {
      x: minX2 - pad,
      y: minY2 - pad,
      w: (maxX2 - minX2) + pad * 2,
      h: (maxY2 - minY2) + pad * 2
    };
  }

  function pointToSegmentDistance(point, a, b) {
    var dx = b.x - a.x;
    var dy = b.y - a.y;
    var lengthSq = dx * dx + dy * dy;
    if (!lengthSq) {
      return Math.sqrt((point.x - a.x) * (point.x - a.x) + (point.y - a.y) * (point.y - a.y));
    }
    var t = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSq;
    t = clamp(t, 0, 1);
    var px = a.x + dx * t;
    var py = a.y + dy * t;
    return Math.sqrt((point.x - px) * (point.x - px) + (point.y - py) * (point.y - py));
  }

  function shapeOutlineHitTest(stroke, point) {
    if (!stroke.points || stroke.points.length < 2) return false;
    var from = stroke.points[0];
    var to = stroke.points[stroke.points.length - 1];
    var limit = Math.max(8, (Number(stroke.size) || 2) / 2 + 6);

    if (stroke.shape === 'ellipse') {
      var cx = (from.x + to.x) / 2;
      var cy = (from.y + to.y) / 2;
      var rx = Math.abs(to.x - from.x) / 2;
      var ry = Math.abs(to.y - from.y) / 2;
      var previous = null;
      for (var i = 0; i <= 36; i++) {
        var angle = (Math.PI * 2 * i) / 36;
        var sample = { x: cx + Math.cos(angle) * rx, y: cy + Math.sin(angle) * ry };
        if (previous && pointToSegmentDistance(point, previous, sample) <= limit) return true;
        previous = sample;
      }
      return false;
    }

    if (stroke.shape === 'rect') {
      var left = Math.min(from.x, to.x);
      var right = Math.max(from.x, to.x);
      var top = Math.min(from.y, to.y);
      var bottom = Math.max(from.y, to.y);
      var corners = [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom }
      ];
      for (var c = 0; c < corners.length; c++) {
        var next = corners[(c + 1) % corners.length];
        if (pointToSegmentDistance(point, corners[c], next) <= limit) return true;
      }
      return false;
    }

    return pointToSegmentDistance(point, from, to) <= limit;
  }

  function strokeHitTest(stroke, point) {
    if (!stroke) return false;

    var bounds = strokeBounds(stroke);
    if (!bounds) return false;

    if (stroke.tool === 'paint') {
      return point.x >= bounds.x && point.x <= bounds.x + bounds.w &&
        point.y >= bounds.y && point.y <= bounds.y + bounds.h;
    }

    if (stroke.tool === 'text') {
      return point.x >= bounds.x - 4 && point.x <= bounds.x + bounds.w + 4 &&
        point.y >= bounds.y - 4 && point.y <= bounds.y + bounds.h + 4;
    }

    if (stroke.tool === 'shape') {
      return shapeOutlineHitTest(stroke, point);
    }

    var points = flattenStrokePoints(stroke);
    if (points.length === 1) {
      return pointToSegmentDistance(point, points[0], points[0]) <= Math.max(8, (Number(stroke.size) || 2) / 2 + 4);
    }
    for (var i = 1; i < points.length; i++) {
      var limit = Math.max(8, (Number(stroke.size) || 2) / 2 + 4);
      if (pointToSegmentDistance(point, points[i - 1], points[i]) <= limit) return true;
    }
    return false;
  }

  function findStrokeAt(drawing, point) {
    for (var i = drawing.strokes.length - 1; i >= 0; i--) {
      var stroke = drawing.strokes[i];
      if (stroke && stroke.tool !== 'paint' && stroke.tool !== 'gap' &&
          stroke.tool !== 'stroke' && strokeHitTest(stroke, point)) return i;
    }
    for (var j = drawing.strokes.length - 1; j >= 0; j--) {
      var fill = drawing.strokes[j];
      if (fill && fill.tool === 'paint' && strokeHitTest(fill, point)) return j;
    }
    return -1;
  }

  function applyInk(drawing, point, color) {
    if (!drawing) return 0;
    var index = findStrokeAt(drawing, point);
    if (index < 0) return 0;
    var target = drawing.strokes[index];
    if (!target || target.tool === 'paint' || target.tool === 'text') return 0;

    var from = String(target.color || '').toLowerCase();
    var to = String(color || state.currentColor || '').toLowerCase();
    if (!to || from === to) return 0;

    var count = 0;
    for (var i = 0; i < drawing.strokes.length; i++) {
      var stroke = drawing.strokes[i];
      if (!stroke || stroke.tool === 'paint' || stroke.tool === 'text' ||
          stroke.tool === 'gap' || stroke.tool === 'stroke') continue;
      if (String(stroke.color || '').toLowerCase() !== from) continue;
      stroke.color = to;
      count++;
    }
    return count;
  }

  function findPaintAt(drawing, point) {
    for (var i = drawing.strokes.length - 1; i >= 0; i--) {
      var stroke = drawing.strokes[i];
      if (stroke && stroke.tool === 'paint' && strokeHitTest(stroke, point)) return i;
    }
    return -1;
  }

  function nearestStrokePoint(drawing, point, maxDistance) {
    if (!drawing) return null;
    var best = null;
    var bestDistance = maxDistance * maxDistance;
    for (var i = 0; i < drawing.strokes.length; i++) {
      var stroke = drawing.strokes[i];
      if (!stroke || stroke.tool === 'paint' || stroke.tool === 'text' ||
          stroke.tool === 'gap' || stroke.tool === 'stroke') continue;
      var points = stroke.points || [];
      for (var j = 0; j < points.length; j++) {
        var dx = points[j].x - point.x;
        var dy = points[j].y - point.y;
        var distance = dx * dx + dy * dy;
        if (distance < bestDistance) {
          bestDistance = distance;
          best = { x: points[j].x, y: points[j].y, pressure: points[j].pressure };
        }
      }
    }
    return best;
  }

  function selectionHandleAt(point, bounds) {
    if (!bounds) return null;
    var b = 4;
    var corners = [
      { x: bounds.x - b, y: bounds.y - b },
      { x: bounds.x + bounds.w + b, y: bounds.y - b },
      { x: bounds.x + bounds.w + b, y: bounds.y + bounds.h + b },
      { x: bounds.x - b, y: bounds.y + bounds.h + b }
    ];

    var rotate = { x: bounds.x + bounds.w / 2, y: bounds.y - b - 24 };
    if (Math.abs(point.x - rotate.x) <= 10 && Math.abs(point.y - rotate.y) <= 10) {
      return { mode: 'rotate', rotate: rotate };
    }

    for (var i = 0; i < corners.length; i++) {
      if (Math.abs(point.x - corners[i].x) <= 9 && Math.abs(point.y - corners[i].y) <= 9) {
        return { mode: 'scale', corner: i, corners: corners };
      }
    }

    var edges = [
      { edge: 'left', x: bounds.x - b, y: bounds.y + bounds.h / 2 },
      { edge: 'right', x: bounds.x + bounds.w + b, y: bounds.y + bounds.h / 2 },
      { edge: 'top', x: bounds.x + bounds.w / 2, y: bounds.y - b },
      { edge: 'bottom', x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h + b }
    ];
    for (var e = 0; e < edges.length; e++) {
      if (Math.abs(point.x - edges[e].x) <= 8 && Math.abs(point.y - edges[e].y) <= 8) {
        return { mode: 'scale', edge: edges[e].edge };
      }
    }

    var outside = point.x < bounds.x - 2 || point.x > bounds.x + bounds.w + 2 ||
      point.y < bounds.y - 2 || point.y > bounds.y + bounds.h + 2;
    if (outside) {
      for (var c = 0; c < corners.length; c++) {
        var dx = point.x - corners[c].x;
        var dy = point.y - corners[c].y;
        var distance = Math.sqrt(dx * dx + dy * dy);
        if (distance > 11 && distance <= 28) {
          return { mode: 'rotate', rotate: corners[c], cornerRotate: true };
        }
      }
    }
    return null;
  }

  function selectionCursorAt(point) {
    var drawing = getSelectedDrawing();
    if (!drawing) return null;
    var indices = state.selectedStrokeIndices || [];
    if (!indices.length && state.selectedStrokeIndex >= 0) indices = [state.selectedStrokeIndex];
    if (!indices.length) return null;
    var bounds = selectionBounds(drawing, indices);
    if (!bounds) return null;
    var handle = selectionHandleAt(point, bounds);
    if (handle) {
      if (handle.mode === 'rotate') return 'grab';
      if (handle.mode === 'scale') {
        if (handle.edge === 'left' || handle.edge === 'right') return 'ew-resize';
        if (handle.edge === 'top' || handle.edge === 'bottom') return 'ns-resize';
        return (handle.corner === 0 || handle.corner === 2) ? 'nwse-resize' : 'nesw-resize';
      }
    }
    if (point.x >= bounds.x && point.x <= bounds.x + bounds.w &&
        point.y >= bounds.y && point.y <= bounds.y + bounds.h) {
      return 'move';
    }
    return null;
  }

