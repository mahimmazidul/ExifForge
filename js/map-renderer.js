(function (root) {
  const LAND_POLYGONS = [
    [[-168,66],[-162,70],[-139,70],[-124,70],[-105,68],[-92,62],[-80,62],[-77,52],[-64,58],[-55,51],[-66,44],[-75,38],[-81,31],[-80,25],[-83,29],[-91,29],[-97,26],[-96,19],[-88,21],[-83,14],[-79,8],[-84,9],[-92,15],[-106,20],[-112,31],[-117,33],[-124,40],[-125,49],[-137,58],[-151,60],[-161,55],[-168,62]],
    [[-52,60],[-42,60],[-34,67],[-18,71],[-18,80],[-36,83],[-58,82],[-70,77],[-56,70],[-54,64]],
    [[-80,9],[-74,11],[-61,10],[-51,2],[-35,-6],[-38,-14],[-42,-23],[-50,-28],[-54,-35],[-65,-42],[-67,-54],[-74,-52],[-73,-40],[-71,-28],[-71,-18],[-81,-5],[-78,2]],
    [[-10,36],[-9,43],[-2,43],[-4,48],[4,51],[10,55],[5,60],[12,66],[22,70],[31,70],[42,67],[56,68],[60,55],[48,46],[38,45],[29,41],[24,37],[16,38],[14,44],[8,44],[2,41],[-4,36]],
    [[-6,50],[2,51],[1,54],[-3,58],[-6,57],[-5,53]],
    [[-17,15],[-15,24],[-8,33],[10,37],[15,32],[25,31],[33,31],[42,13],[51,12],[48,3],[41,-5],[40,-15],[33,-26],[28,-33],[18,-34],[14,-22],[11,-8],[9,4],[0,5],[-8,5],[-14,10]],
    [[44,-25],[48,-24],[50,-13],[47,-14],[44,-19]],
    [[27,41],[37,42],[48,46],[60,55],[62,68],[80,72],[106,75],[128,73],[155,70],[176,66],[162,59],[156,51],[141,53],[135,43],[128,39],[126,35],[121,40],[122,31],[119,24],[109,21],[109,12],[104,10],[101,13],[103,2],[98,10],[96,17],[90,22],[80,15],[77,8],[72,21],[62,25],[56,27],[49,30],[44,12],[36,19],[35,32],[36,36],[27,37]],
    [[130,31],[136,34],[141,36],[142,40],[145,44],[140,43],[138,37],[132,34]],
    [[96,5],[104,0],[106,-6],[102,-5],[96,1]],
    [[106,-6],[115,-8],[114,-7],[106,-5]],
    [[109,1],[117,6],[119,0],[114,-3],[109,-1]],
    [[114,-22],[122,-18],[131,-12],[136,-12],[142,-11],[146,-18],[153,-26],[150,-36],[142,-38],[134,-34],[124,-34],[115,-34],[114,-27]],
    [[167,-46],[174,-41],[178,-37],[173,-35],[172,-42]]
  ];

  function createMapController(canvas, options) {
    const ctx = canvas.getContext("2d");
    let state = {
      lat: options.lat !== undefined ? options.lat : 40.7549,
      lon: options.lon !== undefined ? options.lon : -73.9721,
      heading: options.heading || 0,
      zoom: "world",
      label: options.label || "New York"
    };

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, Math.round(rect.width || 420));
      const h = Math.max(160, Math.round(rect.height || 210));
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w, h };
    }

    function getBounds() {
      if (state.zoom === "region") {
        return {
          minLon: state.lon - 38,
          maxLon: state.lon + 38,
          minLat: Math.max(-82, state.lat - 20),
          maxLat: Math.min(84, state.lat + 20)
        };
      }
      return { minLon: -180, maxLon: 180, minLat: -62, maxLat: 84 };
    }

    function project(lat, lon, w, h, b) {
      const x = ((lon - b.minLon) / (b.maxLon - b.minLon)) * w;
      const y = ((b.maxLat - lat) / (b.maxLat - b.minLat)) * h;
      return { x, y };
    }

    function unproject(x, y, w, h, b) {
      let lon = b.minLon + (x / w) * (b.maxLon - b.minLon);
      let lat = b.maxLat - (y / h) * (b.maxLat - b.minLat);
      if (lon > 180) lon -= 360;
      if (lon < -180) lon += 360;
      lat = Math.max(-85, Math.min(85, lat));
      return { lat: Number(lat.toFixed(6)), lon: Number(lon.toFixed(6)) };
    }

    function getPalette() {
      const light = typeof document !== "undefined" && document.documentElement.dataset.theme === "light";
      if (light) {
        return {
          ocean: "#efeee9",
          grid: "#e2e0d9",
          land: "#d9d7cf",
          coast: "#b9b6ac",
          city: "#8f8d84",
          crosshair: "#b69870",
          accent: "#9c6216",
          pinRing: "#fafaf8",
          label: "#18191b"
        };
      }
      return {
        ocean: "#141518",
        grid: "#1f2024",
        land: "#222429",
        coast: "#363840",
        city: "#52545c",
        crosshair: "#4d4030",
        accent: "#d49b4b",
        pinRing: "#111214",
        label: "#e8e7e3"
      };
    }

    function draw() {
      const { w, h } = resize();
      const b = getBounds();
      const pal = getPalette();

      ctx.fillStyle = pal.ocean;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      const stepLon = state.zoom === "region" ? 10 : 30;
      const stepLat = state.zoom === "region" ? 10 : 30;
      for (let lon = -180; lon <= 180; lon += stepLon) {
        const p = project(0, lon, w, h, b);
        if (p.x >= 0 && p.x <= w) {
          ctx.beginPath();
          ctx.moveTo(p.x, 0);
          ctx.lineTo(p.x, h);
          ctx.stroke();
        }
      }
      for (let lat = -60; lat <= 80; lat += stepLat) {
        const p = project(lat, 0, w, h, b);
        if (p.y >= 0 && p.y <= h) {
          ctx.beginPath();
          ctx.moveTo(0, p.y);
          ctx.lineTo(w, p.y);
          ctx.stroke();
        }
      }

      ctx.fillStyle = pal.land;
      ctx.strokeStyle = pal.coast;
      ctx.lineWidth = 1;

      for (let i = 0; i < LAND_POLYGONS.length; i++) {
        const poly = LAND_POLYGONS[i];
        ctx.beginPath();
        for (let j = 0; j < poly.length; j++) {
          const pt = project(poly[j][1], poly[j][0], w, h, b);
          if (j === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      if (root.ExifData && root.ExifData.CITY_PRESETS) {
        root.ExifData.CITY_PRESETS.forEach((c) => {
          const cp = project(c.clusters[0].lat, c.clusters[0].lon, w, h, b);
          if (cp.x >= 4 && cp.x <= w - 4 && cp.y >= 4 && cp.y <= h - 4) {
            ctx.fillStyle = pal.city;
            ctx.beginPath();
            ctx.arc(cp.x, cp.y, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
        });
      }

      const pin = project(state.lat, state.lon, w, h, b);
      ctx.strokeStyle = pal.crosshair;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(0, pin.y);
      ctx.lineTo(w, pin.y);
      ctx.moveTo(pin.x, 0);
      ctx.lineTo(pin.x, h);
      ctx.stroke();
      ctx.setLineDash([]);

      const rad = ((state.heading - 90) * Math.PI) / 180;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pin.x, pin.y);
      ctx.lineTo(pin.x + Math.cos(rad) * 18, pin.y + Math.sin(rad) * 18);
      ctx.stroke();

      ctx.fillStyle = pal.accent;
      ctx.beginPath();
      ctx.arc(pin.x, pin.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pal.pinRing;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.font = "600 11px 'JetBrains Mono', monospace";
      ctx.fillStyle = pal.label;
      const labelText = state.label || `${state.lat.toFixed(2)}, ${state.lon.toFixed(2)}`;
      const tx = pin.x + 10 + ctx.measureText(labelText).width > w ? pin.x - 10 - ctx.measureText(labelText).width : pin.x + 10;
      const ty = Math.max(16, pin.y - 8);
      ctx.fillText(labelText, tx, ty);
    }

    canvas.addEventListener("click", (ev) => {
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const b = getBounds();
      const coords = unproject(x, y, rect.width, rect.height, b);
      state.lat = coords.lat;
      state.lon = coords.lon;
      state.label = "Custom";
      draw();
      if (typeof options.onPick === "function") options.onPick(coords);
    });

    return {
      update(next) {
        state = { ...state, ...next };
        draw();
      },
      setZoom(mode) {
        state.zoom = mode;
        draw();
      },
      draw
    };
  }

  root.MapRenderer = { createMapController };
})(typeof self !== "undefined" ? self : window);
