console.log("[REA-TAP] build-v3");
(function () {
  var q = [];
  function flush() {
    if (!q.length) return;
    var payload = q.join("\n");
    q = [];
    try {
      wx.request({
        url: "http://127.0.0.1:10103/log",
        method: "POST",
        header: { "content-type": "text/plain" },
        data: payload,
        fail: function () {}
      });
    } catch (e) {}
  }
  setInterval(flush, 300);
  function fmt(args) {
    var parts = [];
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      try { parts.push(typeof a === "string" ? a : JSON.stringify(a)); }
      catch (e) { parts.push(String(a)); }
    }
    return parts.join(" ");
  }
  ["log", "info", "warn", "error", "debug"].forEach(function (k) {
    var orig = console[k] || console.log;
    console[k] = function () {
      try { q.push("[" + k + "] " + fmt(arguments)); if (q.length > 400) q.shift(); } catch (e) {}
      return orig.apply(console, arguments);
    };
  });
  try { GameGlobal.onError = function (m) { q.push("[onError] " + m); }; } catch (e) {}
  try {
    wx.onError(function (e) {
      try { q.push("[wx.onError] " + (e && (e.message || JSON.stringify(e)))) } catch (x) {}
    });
    wx.onUnhandledRejection && wx.onUnhandledRejection(function (e) {
      try {
        var r = e && e.reason;
        q.push("[unhandledRejection] " + (r && (r.stack || r.message) || JSON.stringify(r)));
      } catch (x) {}
    });
  } catch (e) {}
})();
function e() {
  globalThis.__wxRequire = require, require("./web-adapter.68368.js"), globalThis.sdkLoadFunc = function(e) {
    wx.loadSubpackage({
      name: "minisdk",
      success: function() {
        try {
          var a = require("subpackages/minisdk/wxMiniSuperSDK.js").default;
          globalThis.wxEwSDK = a, e()
        } catch (e) {}
      },
      fail: function(e) {
        console.error("分包加载失败:", e)
      }
    })
  }, require("src/polyfills.bundle.43263.js"), require("src/system.bundle.f45da.js");
  var e = wx.getSystemInfoSync();
  if (canvas) {
    var a = canvas.width,
      i = canvas.height;
    e.screenWidth < e.screenHeight ? canvas.width > canvas.height && (a = canvas.height, i = canvas.width) : canvas.width < canvas.height && (a = canvas.height, i = canvas.width), canvas.width = a, canvas.height = i
  }
  canvas && window.devicePixelRatio >= 2 && (canvas.width *= e.devicePixelRatio, canvas.height *= e.devicePixelRatio);
  var n = require("src/import-map.a176f.js").default;
  System.warmup({
    importMap: n,
    importMapUrl: "src/import-map.a176f.js",
    defaultHandler: function(e) {
      require("." + e)
    },
    handlers: {
      "plugin:": function(e) {
        requirePlugin(e)
      },
      "project:": function(e) {
        require(e)
      }
    }
  }), System.import("./application.4fa05.js").then(function(e) {
    return new e.Application
  }).then(function(e) {
    return System.import("cc").then(function(a) {
      return require("./engine-adapter.c33bd.js"), e.init(a)
    }).then(function() {
      return e.start()
    })
  }).catch(function(e) {
    console.error(e)
  })
}

function a(e) {
  wx.loadSubpackage({
    name: "main_scripts",
    success: e,
    fail: function(a) {
      console.error("主脚本分包加载失败:", a), e()
    }
  })
}
"android" === wx.getSystemInfoSync().platform.toLocaleLowerCase() ? GameGlobal.requestAnimationFrame(function() {
  a(e)
}) : a(e);
// [REA] DevTools kills the simulator around a 1GB heap. When the platform
// reports memory pressure, drop unreferenced assets and nudge the GC. A light
// GC tick every 5 minutes keeps the peak lower during long sessions.
(function () {
  function release(force) {
    try { wx.triggerGC && wx.triggerGC(); } catch (e) {}
    if (!force) return;
    try {
      System.import('cc').then(function (cc) {
        try { cc.assetManager && cc.assetManager.releaseUnusedAssets && cc.assetManager.releaseUnusedAssets(); } catch (e) {}
      }).catch(function () {});
    } catch (e) {}
  }
  try {
    wx.onMemoryWarning && wx.onMemoryWarning(function (res) {
      console.warn('[REA] memory warning: ' + (res && res.level));
      release(true);
    });
  } catch (e) {}
  setInterval(function () { release(false); }, 300000);
})();
