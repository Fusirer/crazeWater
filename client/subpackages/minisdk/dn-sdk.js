Object.defineProperty(exports, "__esModule", {
  value: !0
});
var t, e = require("../../@swc/runtime/_instanceof"),
  n = require("../../@swc/runtime/_type_of");

function r(t) {
  return (r = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(t) {
    return typeof t
  } : function(t) {
    return t && "function" == typeof Symbol && t.constructor === Symbol && t !== Symbol.prototype ? "symbol" : typeof t
  })(t)
}

function o(t, e, n) {
  return (e = g(e)) in t ? Object.defineProperty(t, e, {
    value: n,
    enumerable: !0,
    configurable: !0,
    writable: !0
  }) : t[e] = n, t
}

function i(t) {
  return function(t) {
    if (Array.isArray(t)) return u(t)
  }(t) || function(t) {
    if ("undefined" != typeof Symbol && null != t[Symbol.iterator] || null != t["@@iterator"]) return Array.from(t)
  }(t) || a(t) || function() {
    throw TypeError("Invalid attempt to spread non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.")
  }()
}

function a(t, e) {
  if (t) {
    if ("string" == typeof t) return u(t, e);
    var n = Object.prototype.toString.call(t).slice(8, -1);
    return "Object" === n && t.constructor && (n = t.constructor.name), "Map" === n || "Set" === n ? Array.from(t) : "Arguments" === n || /^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(n) ? u(t, e) : void 0
  }
}

function u(t, e) {
  (null == e || e > t.length) && (e = t.length);
  for (var n = 0, r = Array(e); n < e; n++) r[n] = t[n];
  return r
}

function c(t, e) {
  if ("function" != typeof e && null !== e) throw TypeError("Super expression must either be null or a function");
  t.prototype = Object.create(e && e.prototype, {
    constructor: {
      value: t,
      writable: !0,
      configurable: !0
    }
  }), Object.defineProperty(t, "prototype", {
    writable: !1
  }), e && s(t, e)
}

function s(t, e) {
  return (s = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function(t, e) {
    return t.__proto__ = e, t
  })(t, e)
}

function l(t) {
  var e = function() {
    if ("undefined" == typeof Reflect || !Reflect.construct || Reflect.construct.sham) return !1;
    if ("function" == typeof Proxy) return !0;
    try {
      return Boolean.prototype.valueOf.call(Reflect.construct(Boolean, [], function() {})), !0
    } catch (t) {
      return !1
    }
  }();
  return function() {
    var n, r = p(t);
    return n = e ? Reflect.construct(r, arguments, p(this).constructor) : r.apply(this, arguments), d(this, n)
  }
}

function d(t, e) {
  if (e && ("object" === v(e) || "function" == typeof e)) return e;
  if (void 0 !== e) throw TypeError("Derived constructors may only return object or undefined");
  return f(t)
}

function f(t) {
  if (void 0 === t) throw ReferenceError("this hasn't been initialised - super() hasn't been called");
  return t
}

function p(t) {
  return (p = Object.setPrototypeOf ? Object.getPrototypeOf.bind() : function(t) {
    return t.__proto__ || Object.getPrototypeOf(t)
  })(t)
}

function v(t) {
  return (v = "function" == typeof Symbol && "symbol" == r(Symbol.iterator) ? function(t) {
    return r(t)
  } : function(t) {
    return t && "function" == typeof Symbol && t.constructor === Symbol && t !== Symbol.prototype ? "symbol" : r(t)
  })(t)
}

function h(t, n) {
  if (!e._(t, n)) throw TypeError("Cannot call a class as a function")
}

function _(t, e) {
  for (var n = 0; n < e.length; n++) {
    var r = e[n];
    r.enumerable = r.enumerable || !1, r.configurable = !0, "value" in r && (r.writable = !0), Object.defineProperty(t, g(r.key), r)
  }
}

function y(t, e, n) {
  return e && _(t.prototype, e), n && _(t, n), Object.defineProperty(t, "prototype", {
    writable: !1
  }), t
}

function g(t) {
  var e = function(t, e) {
    if ("object" !== v(t) || null === t) return t;
    var n = t[Symbol.toPrimitive];
    if (void 0 !== n) {
      var r = n.call(t, e || "default");
      if ("object" !== v(r)) return r;
      throw TypeError("@@toPrimitive must return a primitive value.")
    }
    return ("string" === e ? String : Number)(t)
  }(t, "string");
  return "symbol" === v(e) ? e : String(e)
}
Object.defineProperty(exports, "__esModule", {
  value: !0
}), exports.SDK = void 0, "undefined" == typeof window && "undefined" != typeof globalThis && (globalThis.window = globalThis);
var m, A, R, k, S = "LOCAL_ID",
  T = "CLICK_ID",
  E = "QUEUE_LOST_MAP",
  b = "REMOTE_CONFIG",
  O = "REMOTE_COMMON_CONFIG",
  I = "OPENID",
  C = {
    reporting: "reporting",
    fail: "fail"
  },
  x = {
    maxSdkInstance: 4,
    maxQueueLength: 500,
    actionParamMaxLength: 1e4,
    autoTrack: !0,
    reportThreshold: 5,
    reportDelay: 1,
    inspectDelay: 30,
    cgiBatchSize: 50,
    requestConcurrency: 4,
    requestTimeout: 1e4,
    signVersion: "1.0",
    realTimeActionList: ["START_APP", "REGISTER", "PURCHASE"]
  },
  w = {
    JS_RUN_ERROR: "JS_RUN_ERROR",
    REQUEST_ERROR: "REQUEST_ERROR",
    REQUEST_CONFIG_ERROR: "REQUEST_CONFIG_ERROR",
    JS_QUEUE_LOG: "JS_QUEUE_LOG",
    PROXY_ERROR: "PROXY_ERROR",
    QUEUE_LOST_NUM: "QUEUE_LOST_NUM",
    SIGN_ERROR: "SIGN_ERROR"
  },
  N = "UNKNOWN",
  D = "TRUE",
  L = "FALSE",
  M = "TICKET_INTERVAL_CHANGE",
  P = (k = function(t) {
    return "".concat("@dn-sdk/minigame", "_").concat("production", "_").concat(t)
  }, {
    getSync: function(t) {
      var e;
      try {
        e = wx.getStorageSync(k(t))
      } catch (t) {
        return console.error("storage get error", t), e
      }
      return e
    },
    setSync: function(t, e) {
      try {
        wx.setStorageSync(k(t), e)
      } catch (t) {
        return console.error("storage set error", t), !1
      }
      return !0
    }
  }),
  q = function() {
    if (R) return R;
    try {
      return R = wx.getSystemInfoSync()
    } catch (t) {
      return {}
    }
  },
  U = function() {
    if (!m) {
      var t = q(),
        e = t.system,
        n = void 0 === e ? "" : e,
        r = (null == n ? void 0 : n.split(" ")) || [],
        o = function(t) {
          if (!t) return N;
          var e = (null == t ? void 0 : t.toUpperCase()) || "";
          return e.indexOf("ANDROID") > -1 ? "ANDROID" : e.indexOf("IOS") > -1 ? "IOS" : e.indexOf("MAC") > -1 ? "OSX" : e.indexOf("WINDOWS") > -1 ? "WINDOWS" : N
        }(r[0]),
        i = r && !(r.length <= 0) ? 2 === r.length ? r[1] : 3 === r.length && "Windows" === r[0] ? "".concat(r[1], " ").concat(r[2]) : r[r.length - 1] : "";
      m = {
        benchmark_level: t.benchmarkLevel,
        device_brand: t.brand,
        screen_height: Math.floor(t.screenHeight),
        screen_width: Math.floor(t.screenWidth),
        wx_lib_version: t.SDKVersion,
        wx_version: t.version,
        wx_platform: t.platform,
        device_model: t.model,
        os: o,
        os_version: i
      }
    }
    return m
  },
  F = function() {
    try {
      if (A) return A;
      A || (A = P.getSync(S) || ""), A || (A = tt(), P.setSync(S, A))
    } catch (t) {}
    return A
  },
  j = (tG = "unknown", tB = !1, function() {
    if (!tB) try {
      wx.getNetworkType({
        success: function(t) {
          tG = t.networkType
        },
        fail: function() {
          tG = "unknown"
        }
      }), wx.onNetworkStatusChange(function(t) {
        tG = t.networkType
      }), tB = !0
    } catch (t) {}
    return tG
  });
j();
var G = (tV = "", function() {
    return tV || (tV = P.getSync(I) || ""), tV
  }),
  B = function() {
    if (tK) return tK;
    try {
      var t = wx.getAccountInfoSync();
      return z(t.miniProgram) ? tK = t.miniProgram : {}
    } catch (t) {
      return {}
    }
  };

function V(t, e) {
  try {
    var n = U(),
      r = B(),
      o = {
        sdk_version: "1.5.7",
        sdk_name: "@dn-sdk/minigame",
        device_brand: null == n ? void 0 : n.device_brand,
        device_model: null == n ? void 0 : n.device_model,
        wx_version: null == n ? void 0 : n.wx_version,
        wx_lib_version: null == n ? void 0 : n.wx_lib_version,
        wx_platform: null == n ? void 0 : n.wx_platform,
        os: null == n ? void 0 : n.os,
        os_version: null == n ? void 0 : n.os_version,
        local_id: F(),
        env_version: null == r ? void 0 : r.envVersion,
        appid: null == r ? void 0 : r.appId
      },
      i = Object.assign(o, t);
    wx.request({
      url: "https://api.datanexus.qq.com/data-nexus-trace/log",
      data: i,
      method: "POST",
      timeout: x.requestTimeout,
      success: function(t) {
        "function" == typeof e && 200 === (null == t ? void 0 : t.statusCode) && e()
      }
    })
  } catch (t) {
    tc.error(t)
  }
}
var K = function() {
  function t() {
    h(this, t)
  }
  return y(t, null, [{
    key: "revise",
    value: function(t) {
      t > 0 && !this.isRevised && (this.offsetTime = t - Date.now(), this.isRevised = !0)
    }
  }, {
    key: "getRevisedcurrentTimeMillis",
    value: function() {
      return this.isRevised ? Date.now() + this.offsetTime : -1
    }
  }]), t
}();

function Q(t) {
  return new Promise(function(e, n) {
    wx.request({
      method: "POST",
      url: "https://api.datanexus.qq.com/data-nexus-config/v1/sdk/config/get",
      data: t,
      timeout: x.requestTimeout,
      success: function(t) {
        W(t, e, "config/get", n), Y(t)
      },
      fail: function(t) {
        J(t, "config/get", n)
      }
    })
  })
}

function W(t, e, n, r) {
  var o, i, a, u, c = null == t ? void 0 : t.statusCode,
    s = null == (o = null == t ? void 0 : t.data) ? void 0 : o.code;
  if (200 !== c || 0 !== s) {
    var l = s;
    200 !== c && (l = "number" == typeof c ? -1 * c : -888), V({
      log_type: w.REQUEST_CONFIG_ERROR,
      message: "cgiName: ".concat(n, ", statusCode: ").concat(c, ", code: ").concat(s, ", traceid: ").concat(null == (a = null == t ? void 0 : t.data) ? void 0 : a.trace_id),
      code: l
    }), null == r || r(null == (u = null == t ? void 0 : t.data) ? void 0 : u.data)
  } else e(null == (i = t.data) ? void 0 : i.data)
}

function J(t, e, n) {
  V({
    log_type: w.REQUEST_CONFIG_ERROR,
    message: "cgiName: ".concat(e, " , message: ").concat(null == t ? void 0 : t.errMsg, " "),
    code: "number" == typeof(null == t ? void 0 : t.errno) ? -1 * t.errno : -999
  }), null == n || n(t)
}

function Y(t) {
  var e, n = 1 * (null == (e = null == t ? void 0 : t.header) ? void 0 : e["Server-Time"]);
  n > 17266752e5 && K.revise(n)
}
K.offsetTime = 0, K.isRevised = !1;
var H = Object.prototype.toString,
  z = function(t) {
    return "[object Object]" === H.call(t)
  },
  $ = function(t) {
    return "[object Array]" === H.call(t)
  },
  Z = function(t) {
    return "[object Function]" === H.call(t)
  },
  X = new Date().getTime();

function tt() {
  var t = new Date().getTime(),
    e = Math.abs(1e3 * (t - X));
  return "xxxxxxxxxxxx4xxxyxxxxxxxxxxxxxxx".replace(/[xy]/g, function(n) {
    var r = 16 * Math.random();
    return t > 0 ? (r = (t + r) % 16 | 0, t = Math.floor(t / 16)) : (r = (e + r) % 16 | 0, e = Math.floor(e / 16)), ("x" === n ? r : 3 & r | 8).toString(16).replace(/-/g, "")
  })
}
var te = /^v?(?:\d+)(\.(?:[x*]|\d+)(\.(?:[x*]|\d+)(\.(?:[x*]|\d+))?(?:-[\da-z\-]+(?:\.[\da-z\-]+)*)?(?:\+[\da-z\-]+(?:\.[\da-z\-]+)*)?)?)?$/i,
  tn = function(t) {
    if ("string" != typeof t) throw TypeError("Invalid argument expected string");
    if (!te.test(t)) throw Error("Invalid argument not valid semver ('".concat(t, "' received)"))
  },
  tr = function(t) {
    return isNaN(Number(t)) ? t : Number(t)
  },
  to = function(t) {
    var e = t.replace(/^v/, "").replace(/\+.*$/, ""),
      n = -1 === e.indexOf("-") ? e.length : e.indexOf("-"),
      r = e.substring(0, n).split(".");
    return r.push(e.substring(n + 1)), r
  },
  ti = function(t, e) {
    [t, e].forEach(tn);
    for (var n = to(t), r = to(e), o = 0; o < Math.max(n.length - 1, r.length - 1); o++) {
      var i = parseInt(n[o] || "0", 10),
        a = parseInt(r[o] || "0", 10);
      if (i > a) return 1;
      if (a > i) return -1
    }
    var u = n[n.length - 1],
      c = r[r.length - 1];
    if (u && c)
      for (var s = u.split(".").map(tr), l = c.split(".").map(tr), d = 0; d < Math.max(s.length, l.length); d++) {
        if (void 0 === s[d] || "string" == typeof l[d] && "number" == typeof s[d]) return -1;
        if (void 0 === l[d] || "string" == typeof s[d] && "number" == typeof l[d] || s[d] > l[d]) return 1;
        if (l[d] > s[d]) return -1
      } else if (u || c) return u ? -1 : 1;
    return 0
  };

function ta(t, e) {
  return Object.prototype.hasOwnProperty.call(t, e)
}
var tu = function(t) {
    try {
      return t && "string" == typeof t ? -1 === (t = t.replace(/\s/g, "")).indexOf(".") ? t : t.split(".").slice(0, 2).join(".") : ""
    } catch (e) {
      return t
    }
  },
  tc = function() {
    function t() {
      h(this, t)
    }
    return y(t, null, [{
      key: "error",
      value: function(t) {
        for (var e, n = arguments.length, r = Array(n > 1 ? n - 1 : 0), o = 1; o < n; o++) r[o - 1] = arguments[o];
        (e = console).error.apply(e, ["".concat("[@dn-sdk/minigame v1.5.7]", ": ").concat(t)].concat(r))
      }
    }, {
      key: "info",
      value: function(e) {
        for (var n, r = arguments.length, o = Array(r > 1 ? r - 1 : 0), i = 1; i < r; i++) o[i - 1] = arguments[i];
        t.debug && (n = console).info.apply(n, ["".concat("[@dn-sdk/minigame v1.5.7]", ": ").concat(e)].concat(o))
      }
    }, {
      key: "log",
      value: function(e) {
        for (var n, r = arguments.length, o = Array(r > 1 ? r - 1 : 0), i = 1; i < r; i++) o[i - 1] = arguments[i];
        t.debug && (n = console).log.apply(n, ["".concat("[@dn-sdk/minigame v1.5.7]", ": ").concat(e)].concat(o))
      }
    }, {
      key: "warn",
      value: function(t) {
        for (var e, n = arguments.length, r = Array(n > 1 ? n - 1 : 0), o = 1; o < n; o++) r[o - 1] = arguments[o];
        (e = console).warn.apply(e, ["".concat("[@dn-sdk/minigame v1.5.7]", ": ").concat(t)].concat(r))
      }
    }, {
      key: "devLog",
      value: function(e) {
        for (var n, r = arguments.length, o = Array(r > 1 ? r - 1 : 0), i = 1; i < r; i++) o[i - 1] = arguments[i];
        t.isDev && (n = console).log.apply(n, ["".concat("[@dn-sdk/minigame v1.5.7]", ": ").concat(e)].concat(o))
      }
    }]), t
  }();
tc.debug = !1, tc.isDev = !1;
var ts = y(function t() {
  h(this, t)
});
ts.hasDirectGameMask = !1, ts.activeDuration = 0;
var tl = function() {
  if (!tQ) try {
    var t = wx.getLaunchOptionsSync(),
      e = t.query.gdt_vid || "";
    e ? ts.hasDirectGameMask || P.setSync(T, e) : e = P.getSync(T) || "";
    var n = JSON.stringify(t);
    n.length > 1e4 && (n = JSON.stringify({
      cut: 1,
      scene: t.scene
    })), tQ = {
      source_scene: t.scene,
      pkg_channel_id: t.query.wxgamepro || "",
      ad_trace_id: e,
      launch_options: n,
      channel: function(t) {
        var e = null == t ? void 0 : t.query;
        if (!z(e)) return "";
        var n = "";
        return e.gdt_vid || [1045, 1046, 1084].indexOf(null == t ? void 0 : t.scene) > -1 ? n = "TENCENT" : e.clue_token || e.clickid && e.item_id ? n = "BYTEDANCE" : e.callback && "kuaishou" === e.ksChannel ? n = "KUAISHOU" : e.bd_vid || e.ai && e.d && e.q && e.c ? n = "BAIDU" : e.uctrackid ? n = "ALIBABA" : (e.trackid || e.imp || [1065, 1069, 1194].indexOf(null == t ? void 0 : t.scene) > -1 && (e.callback || e.u)) && (n = "OTHERS"), n
      }(t)
    }
  } catch (t) {
    tQ = {}, tc.log("获取场景值和渠道号失败", t)
  }
  return tQ
};

function td(t, e, n) {
  var r = n.value;
  return n.value = function() {
    for (var n = arguments.length, o = Array(n), i = 0; i < n; i++) o[i] = arguments[i];
    try {
      return r.apply(this, o)
    } catch (n) {
      try {
        tc.error.apply(tc, ["calling ".concat(t.constructor.name, ".").concat(e, " error with arguments")].concat(o)), tc.error(n);
        var a = {
          log_type: w.JS_RUN_ERROR,
          message: "[safeExcutable] ".concat(t.constructor.name, ".").concat(e, ": ").concat(null == n ? void 0 : n.message),
          err_stack: null == n ? void 0 : n.stack
        };
        Z(this.reportLog) ? this.reportLog(a) : V(a)
      } catch (t) {}
    }
  }, n
}
var tf = Object.defineProperty,
  tp = Object.getOwnPropertyDescriptor,
  tv = function(t, e, n, r) {
    for (var o, i = r > 1 ? void 0 : r ? tp(e, n) : e, a = t.length - 1; a >= 0; a--)(o = t[a]) && (i = (r ? o(e, n, i) : o(i)) || i);
    return r && i && tf(e, n, i), i
  },
  th = function() {
    function t(e) {
      var n = e.userActionSetId,
        r = e.maxLength;
      h(this, t), this.lostActionMaps = {}, this.stack = [], this.localStorageKey = "", this.localStorageKey = "".concat("QUEUE_ACTIONS", "_").concat(null == n ? void 0 : n.toString()), this.maxLength = void 0 === r ? 500 : r, this.userActionSetId = n, this.setTimeStamp(), this.init()
    }
    return y(t, [{
      key: "getItems",
      value: function() {
        return this.stack
      }
    }, {
      key: "getStorage",
      value: function() {
        return JSON.parse((null == P ? void 0 : P.getSync(this.localStorageKey)) || "[]")
      }
    }, {
      key: "reportLostNum",
      value: function() {
        var t = this,
          e = Object.assign({}, this.lostActionMaps),
          n = [];
        for (var r in e) {
          var o = null == r ? void 0 : r.split("_");
          n.push({
            queue_lost_session_id: o[0],
            queue_lost_timestamp: o[1],
            queue_lost_num: e[r]
          })
        }
        n.length && (this.setTimeStamp(), n.forEach(function(e) {
          var n = Object.assign({}, {
              user_action_set_id: t.userActionSetId,
              log_type: w.QUEUE_LOST_NUM
            }, e),
            r = null == e ? void 0 : e.queue_lost_session_id,
            o = null == e ? void 0 : e.queue_lost_timestamp,
            i = "".concat(r, "_").concat(o);
          V(n, function() {
            ta(t.lostActionMaps, i) && (delete t.lostActionMaps[i], P.setSync(E, JSON.stringify(t.lostActionMaps)))
          })
        }))
      }
    }, {
      key: "getLostMaps",
      value: function() {
        return this.lostActionMaps
      }
    }, {
      key: "init",
      value: function() {
        var t = this,
          e = this.getStorage(),
          n = null == e ? void 0 : e.map(function(t) {
            return t.inner_status === (null == C ? void 0 : C.reporting) ? Object.assign({}, t, {
              inner_status: null == C ? void 0 : C.fail,
              is_retry: !0,
              retry_count: t.retry_count + 1
            }) : t
          });
        this.stack = n, this.lostActionMaps = JSON.parse(P.getSync(E) || "{}"), setTimeout(function() {
          t.reportLostNum()
        }, 1e3)
      }
    }, {
      key: "addItem",
      value: function(t) {
        var e;
        null == (e = null == this ? void 0 : this.stack) || e.push(t)
      }
    }, {
      key: "removeItems",
      value: function(t) {
        var e, n = null == (e = null == this ? void 0 : this.stack) ? void 0 : e.filter(function(e) {
          return !(null != t && t.includes(null == e ? void 0 : e.action_id))
        });
        this.stack = n
      }
    }, {
      key: "updateForReportFail",
      value: function(t) {
        var e;
        this.stack = null == (e = this.stack) ? void 0 : e.map(function(e) {
          return null != t && t.includes(null == e ? void 0 : e.action_id) ? Object.assign({}, e, {
            inner_status: null == C ? void 0 : C.fail,
            retry_count: e.retry_count + 1,
            is_retry: !0
          }) : e
        })
      }
    }, {
      key: "updateForReporting",
      value: function(t) {
        var e;
        this.stack = null == (e = this.stack) ? void 0 : e.map(function(e) {
          return null != t && t.includes(null == e ? void 0 : e.action_id) ? Object.assign({}, e, {
            inner_status: null == C ? void 0 : C.reporting
          }) : e
        })
      }
    }, {
      key: "updateAllStack",
      value: function(t) {
        this.stack = t
      }
    }, {
      key: "updateToStorage",
      value: function() {
        P.setSync(this.localStorageKey, JSON.stringify(this.stack))
      }
    }, {
      key: "updateLostAction",
      value: function(t) {
        if (t) {
          var e = "".concat(t, "_").concat(this.timeStamp),
            n = this.lostActionMaps[e] || 0;
          this.lostActionMaps[e] = n + 1, P.setSync(E, JSON.stringify(this.lostActionMaps))
        }
      }
    }, {
      key: "setTimeStamp",
      value: function() {
        this.timeStamp = Date.now().toString()
      }
    }]), t
  }();
tv([td], th.prototype, "getItems", 1), tv([td], th.prototype, "getStorage", 1), tv([td], th.prototype, "reportLostNum", 1), tv([td], th.prototype, "getLostMaps", 1), tv([td], th.prototype, "init", 1), tv([td], th.prototype, "addItem", 1), tv([td], th.prototype, "removeItems", 1), tv([td], th.prototype, "updateForReportFail", 1), tv([td], th.prototype, "updateForReporting", 1), tv([td], th.prototype, "updateAllStack", 1), tv([td], th.prototype, "updateToStorage", 1), tv([td], th.prototype, "updateLostAction", 1);
var t_ = Object.defineProperty,
  ty = Object.getOwnPropertyDescriptor,
  tg = function(t, e, n, r) {
    for (var o, i = r > 1 ? void 0 : r ? ty(e, n) : e, a = t.length - 1; a >= 0; a--)(o = t[a]) && (i = (r ? o(e, n, i) : o(i)) || i);
    return r && i && t_(e, n, i), i
  },
  tm = function(t) {
    c(n, th);
    var e = l(n);

    function n(t) {
      var r, o = t.userActionSetId,
        i = t.maxLength,
        a = t.ogEvents;
      return h(this, n), (r = e.call(this, {
        userActionSetId: o,
        maxLength: void 0 === i ? 500 : i
      })).ogEvents = void 0 === a ? [] : a, r
    }
    return y(n, [{
      key: "getReportableActions",
      value: function() {
        var t = arguments.length > 0 && void 0 !== arguments[0] ? arguments[0] : 100,
          e = this.getItems(),
          n = [];
        return null == e || e.forEach(function(e) {
          (null == n ? void 0 : n.length) < t && (null == e ? void 0 : e.inner_status) !== (null == C ? void 0 : C.reporting) && (null == n || n.push(e))
        }), n
      }
    }, {
      key: "addAction",
      value: function(t) {
        var e = {
            code: 0,
            message: "成功",
            actionId: t.action_id
          },
          n = this.getItems();
        if ((null == n ? void 0 : n.length) >= this.maxLength) {
          var r = "队列长度超过最大限制".concat(this.maxLength, "条，SDK将按照行为优先级排序，丢弃优先级最低的行为事件");
          tc.warn(r), V({
            user_action_set_id: this.userActionSetId,
            log_type: w.JS_QUEUE_LOG,
            message: "队列长度超过限制"
          });
          var o = this.sortQueue(t, n);
          tc.debug && tc.info("超过".concat(this.maxLength, "条按优先级排序的队列："), o.concat([]));
          var i = o.pop();
          this.updateAllStack(o), this.updateLostAction((null == i ? void 0 : i.session_id) || ""), (null == i ? void 0 : i.action_id) === t.action_id && (e = {
            code: 103,
            message: "缓存队列已满，主动丢弃行为"
          })
        } else this.addItem(t);
        return ts.hasDirectGameMask || this.updateToStorage(), e
      }
    }, {
      key: "removeActions",
      value: function(t) {
        this.removeItems(t), this.updateToStorage()
      }
    }, {
      key: "updateActionsForReportFail",
      value: function(t) {
        this.updateForReportFail(t), this.updateToStorage()
      }
    }, {
      key: "updateActionsForReporting",
      value: function(t) {
        this.updateForReporting(t), this.updateToStorage()
      }
    }, {
      key: "getReportableActionsLength",
      value: function() {
        var t = this.getItems().filter(function(t) {
          return (null == t ? void 0 : t.inner_status) !== (null == C ? void 0 : C.reporting)
        });
        return null == t ? void 0 : t.length
      }
    }, {
      key: "sortQueue",
      value: function(t, e) {
        var n = this,
          r = {},
          o = null == t ? void 0 : t.action_time,
          i = e.concat([t]),
          a = function(t) {
            return r[t.action_id] || (r[t.action_id] = n.caculateWeight(o, t)), r[t.action_id]
          };
        return i.sort(function(t, e) {
          return a(e) - a(t)
        })
      }
    }, {
      key: "caculateWeight",
      value: function(t, e) {
        var n, r = 0,
          o = this.formatWeight(t, null == e ? void 0 : e.action_time),
          i = o.ogWeight,
          a = o.sdkWeight,
          u = o.userWeight;
        null != (n = this.ogEvents) && n.includes(null == e ? void 0 : e.action_type) && (r += i), null != e && e.is_sdk_auto_track ? r += a : r += u;
        var c = t - (null == e ? void 0 : e.action_time) + 1;
        return c > 0 ? r + 1 / c : r
      }
    }, {
      key: "formatWeight",
      value: function(t, e) {
        var n = 1e3,
          r = 10,
          o = 100;
        return t - e > 2592e6 && (n /= 100, r /= 100, o /= 100), {
          ogWeight: n,
          sdkWeight: r,
          userWeight: o
        }
      }
    }]), n
  }();
tg([td], tm.prototype, "getReportableActions", 1), tg([td], tm.prototype, "addAction", 1), tg([td], tm.prototype, "removeActions", 1), tg([td], tm.prototype, "updateActionsForReportFail", 1), tg([td], tm.prototype, "updateActionsForReporting", 1), tg([td], tm.prototype, "getReportableActionsLength", 1), tg([td], tm.prototype, "sortQueue", 1), tg([td], tm.prototype, "caculateWeight", 1), tg([td], tm.prototype, "formatWeight", 1);
var tA = function() {
  function t() {
    h(this, t), this.events = {}
  }
  return y(t, [{
    key: "subscribe",
    value: function(e, n) {
      t.checkCallback(n), $(this.events[e]) ? this.events[e].push(n) : this.events[e] = [n]
    }
  }, {
    key: "once",
    value: function(e, n) {
      t.checkCallback(n), this.subscribe(this.onceEventName(e), n)
    }
  }, {
    key: "unsubscribe",
    value: function(e, n) {
      t.checkCallback(n), $(this.events[e]) && (this.events[e] = this.events[e].filter(function(t) {
        return t !== n
      })), $(this.events[this.onceEventName(e)]) && (this.events[this.onceEventName(e)] = this.events[this.onceEventName(e)].filter(function(t) {
        return t !== n
      }))
    }
  }, {
    key: "publish",
    value: function(t) {
      for (var e = arguments.length, n = Array(e > 1 ? e - 1 : 0), r = 1; r < e; r++) n[r - 1] = arguments[r];
      var o = Date.now();
      $(this.events[t]) && this.events[t].forEach(function(t) {
        return t.apply(void 0, [o].concat(n))
      }), $(this.events[this.onceEventName(t)]) && (this.events[this.onceEventName(t)].forEach(function(t) {
        return t.apply(void 0, [o].concat(n))
      }), this.events[this.onceEventName(t)] = [])
    }
  }, {
    key: "onceEventName",
    value: function(t) {
      return "once_event_prefix_".concat(t)
    }
  }], [{
    key: "checkCallback",
    value: function(e) {
      Z(e) || tc.error(t.ERROR_CALLBACK_IS_NOT_A_FUNCTION)
    }
  }]), t
}();
tA.ERROR_CALLBACK_IS_NOT_A_FUNCTION = "callback 不是函数";
var tR = new tA,
  tk = ["REGISTER", "VIEW_CONTENT", "ADD_TO_CART", "PURCHASE", "COMPLETE_ORDER", "ADD_TO_WISHLIST", "START_APP", "CREATE_ROLE", "AUTHORIZE", "TUTORIAL_FINISH", "START_PAY", "FINISH_PAY"],
  tS = "START_APP",
  tT = "TICKET",
  tE = "ENTER_FOREGROUND",
  tb = "ENTER_BACKGROUND",
  tO = "LOGIN",
  tI = "SHARE",
  tC = "TAP_GAME_CLUB",
  tx = "CREATE_GAME_CLUB",
  tw = "JOIN_GAME_ROOM",
  tN = "FINISH_PAY",
  tD = "START_PAY",
  tL = "ADD_TO_WISHLIST",
  tM = ["REGISTER", "START_APP", "RE_ACTIVE"],
  tP = ["TICKET", "ENTER_FOREGROUND", "ENTER_BACKGROUND"],
  tq = new(function() {
    function t() {
      h(this, t), this.channelClaimActionList = tM, this.noClaimActionList = tP, this.realTimeActionList = x.realTimeActionList, this.ticketInterval = 60, this.requestTimeout = x.requestTimeout, this.loadConfig()
    }
    return y(t, [{
      key: "getChannelClaimActionList",
      value: function() {
        return this.channelClaimActionList
      }
    }, {
      key: "getNoClaimActionList",
      value: function() {
        return this.noClaimActionList
      }
    }, {
      key: "getRealTimeActionList",
      value: function() {
        return this.realTimeActionList
      }
    }, {
      key: "getTicketInterval",
      value: function() {
        return this.ticketInterval
      }
    }, {
      key: "getRequestTimeout",
      value: function() {
        return this.requestTimeout
      }
    }, {
      key: "loadConfig",
      value: function() {
        var t = this;
        try {
          if ("undefined" == typeof wx) return;
          var e = P.getSync(O);
          e && this.updateConfig(e), Q({
            conf_name: "mini_game_sdk_common",
            conf_key: "config"
          }).then(function(e) {
            e && z(e) && (t.updateConfig(e), P.setSync(O, e))
          })
        } catch (t) {
          console.error(t)
        }
      }
    }, {
      key: "updateConfig",
      value: function(t) {
        t.channelClaimActionList && $(t.channelClaimActionList) && (this.channelClaimActionList = t.channelClaimActionList), t.noClaimActionList && $(t.noClaimActionList) && (this.noClaimActionList = t.noClaimActionList), t.realTimeActionList && $(t.realTimeActionList) && (this.realTimeActionList = t.realTimeActionList), t.ticketInterval && "number" == typeof t.ticketInterval && t.ticketInterval > 1 && t.ticketInterval !== this.ticketInterval && (this.ticketInterval = t.ticketInterval, tR.publish(M)), t.requestTimeout && "number" == typeof t.requestTimeout && t.requestTimeout > 5e3 && (this.requestTimeout = t.requestTimeout)
      }
    }]), t
  }()),
  tU = (tW = !0, tJ = !0, tY = !0, tH = !0, tz = !0, t$ = !1, function() {
    if (!t$) {
      t$ = !0;
      var t = P.getSync(b);
      if ((null == t ? void 0 : t.bg) === D ? tW = !0 : (null == t ? void 0 : t.bg) === L && (tW = !1), (null == t ? void 0 : t.fg) === D ? tJ = !0 : (null == t ? void 0 : t.fg) === L && (tJ = !1), (null == t ? void 0 : t.st) === D ? tY = !0 : (null == t ? void 0 : t.st) === L && (tY = !1), (null == t ? void 0 : t.ti) === D ? tH = !0 : (null == t ? void 0 : t.ti) === L && (tH = !1), tc.devLog("当前缓存开关 bgOn，fgOn，stOn，tiOn：", tW, tJ, tY, tH), tY && tR.publish(tS), tH) {
        var e = function() {
            tz && tR.publish(tT)
          },
          n = setInterval(e, 1e3 * tq.getTicketInterval());
        tR.subscribe(M, function() {
          n && clearInterval(n), n = setInterval(e, 1e3 * tq.getTicketInterval())
        })
      }
      wx.onShow(function(t) {
        if (tz = !0, tJ) {
          var e = "";
          try {
            (e = JSON.stringify(t)).length > 1e4 && (e = JSON.stringify({
              cut: 1,
              scene: t.scene
            }))
          } catch (t) {}
          tR.publish(tE, {
            enter_options: e
          })
        }
      }), wx.onHide(function() {
        if (tz = !1, tW) {
          var t = 0;
          0 !== ts.activeDuration && (t = Date.now() - ts.activeDuration, ts.activeDuration = 0), tR.publish(tb, {
            duration: t > 0 ? t : 0
          })
        }
      })
    }
  }),
  tF = "undefined" != typeof globalThis ? globalThis : "undefined" != typeof window ? window : "undefined" != typeof global ? global : "undefined" != typeof self ? self : {};

function tj(t) {
  return t && t.__esModule && Object.prototype.hasOwnProperty.call(t, "default") ? t.default : t
}
var tG, tB, tV, tK, tQ, tW, tJ, tY, tH, tz, t$, tZ, tX = tj(function() {
    var t, n = null;

    function r(t) {
      return !!t && ("object" == v(t) || "function" == typeof t)
    }

    function o(t) {
      if (null !== t && !r(t)) throw TypeError("Object prototype may only be an Object or null: " + t)
    }
    var i = Object,
      a = !(!i.create && e._({
        __proto__: null
      }, i)),
      u = i.create || (a ? function(t) {
        return o(t), {
          __proto__: t
        }
      } : function(t) {
        if (o(t), null === t) throw SyntaxError("Native Object.create is required to create objects with null prototype");
        var e = function() {};
        return e.prototype = t, new e
      }),
      c = function() {
        return null
      },
      s = i.getPrototypeOf || ([].__proto__ === Array.prototype ? function(t) {
        var e = t.__proto__;
        return r(e) ? e : null
      } : c);
    return (t = function(l, d) {
      if (void 0 === (this && e._(this, t) ? this.constructor : void 0)) throw TypeError("Constructor Proxy requires 'new'");
      if (!r(l) || !r(d)) throw TypeError("Cannot create proxy with a non-object as target or handler");
      var f = function() {};
      n = function() {
        l = null, f = function(t) {
          throw TypeError("Cannot perform '".concat(t, "' on a proxy that has been revoked"))
        }
      }, setTimeout(function() {
        n = null
      }, 0);
      var p = d;
      for (var v in d = {
          get: null,
          set: null,
          apply: null,
          construct: null
        }, p) {
        if (!(v in d)) throw TypeError("Proxy polyfill does not support trap '".concat(v, "'"));
        d[v] = p[v]
      }
      "function" == typeof p && (d.apply = p.apply.bind(p));
      var h, _ = s(l),
        y = !1,
        g = !1;
      "function" == typeof l ? (h = function() {
        var t = this && this.constructor === h,
          e = Array.prototype.slice.call(arguments);
        return f(t ? "construct" : "apply"), t && d.construct ? d.construct.call(this, l, e) : !t && d.apply ? d.apply(l, this, e) : t ? (e.unshift(l), new(l.bind.apply(l, e))) : l.apply(this, e)
      }, y = !0) : e._(l, Array) ? (h = [], g = !0) : h = a || null !== _ ? u(_) : {};
      var m = d.get ? function(t) {
          return f("get"), d.get(this, t, h)
        } : function(t) {
          return f("get"), this[t]
        },
        A = d.set ? function(t, e) {
          f("set"), d.set(this, t, e, h)
        } : function(t, e) {
          f("set"), this[t] = e
        },
        R = i.getOwnPropertyNames(l),
        k = {};
      R.forEach(function(t) {
        if (!y && !g || !(t in h)) {
          var e = {
            enumerable: !!i.getOwnPropertyDescriptor(l, t).enumerable,
            get: m.bind(l, t),
            set: A.bind(l, t)
          };
          i.defineProperty(h, t, e), k[t] = !0
        }
      });
      var S = !0;
      if (y || g) {
        var T = i.setPrototypeOf || ([].__proto__ === Array.prototype ? function(t, e) {
          return o(e), t.__proto__ = e, t
        } : c);
        _ && T(h, _) || (S = !1)
      }
      if (d.get || !S)
        for (var E in l) k[E] || i.defineProperty(h, E, {
          get: m.bind(l, E)
        });
      return i.seal(l), i.seal(h), h
    }).revocable = function(e, r) {
      return {
        proxy: new t(e, r),
        revoke: n
      }
    }, t
  }),
  t0 = {};
try {
  tZ || (tZ = tX())
} catch (t) {
  t6(t)
}

function t1(t, e, n, r) {
  try {
    if (!tZ || null == t || !t[e]) return;
    t[e] = new tZ(t[e], {
      apply: function(t, e, o) {
        r && t3(function() {
          return r.apply(void 0, i(o))
        });
        var a, u, c = !!(null != (a = o[0]) && a.success || null != (u = o[0]) && u.fail);
        c && ["success", "fail"].forEach(function(t) {
          if (o[0][t]) try {
            o[0][t] = new tZ(o[0][t], {
              apply: function(e, r, a) {
                return t3(function() {
                  return n.apply(void 0, [t, o[0]].concat(i(a)))
                }), e.apply(r, a)
              }
            })
          } catch (t) {
            t6(t)
          }
        });
        var s = t.apply(e, o);
        return !c && s && "[object Promise]" === Object.prototype.toString.call(s) ? s.then(function(t) {
          return t3(function() {
            return n("success", o[0], t)
          }), t
        }).catch(function(t) {
          throw t3(function() {
            return n("fail", o[0], t)
          }), t
        }) : s
      }
    })
  } catch (t) {
    t6(t)
  }
}

function t5(t, e, n) {
  try {
    if (!tZ || null == t || !t[e]) return;
    t[e] = new tZ(t[e], {
      apply: function(t, e, r) {
        var o = "function" == typeof r[0];
        if (o) try {
          r[0] = new tZ(r[0], {
            apply: function(t, e, r) {
              var o = t.call.apply(t, [e].concat(i(r)));
              return t3(function() {
                return n(o)
              }), o
            }
          })
        } catch (t) {
          t6(t)
        }
        var a = t.call.apply(t, [e].concat(i(r)));
        return o || t3(function() {
          return n(a)
        }), a
      }
    })
  } catch (t) {
    t6(t)
  }
}

function t2(t) {
  var e = arguments.length > 1 && void 0 !== arguments[1] ? arguments[1] : "",
    n = arguments.length > 2 ? arguments[2] : void 0,
    r = arguments.length > 3 && void 0 !== arguments[3] ? arguments[3] : [],
    o = arguments.length > 4 ? arguments[4] : void 0;
  try {
    if (!tZ || null == t || !t[e]) return;
    t[e] = new tZ(t[e], {
      apply: function(t, a, u) {
        var c = t.call.apply(t, [a].concat(i(u)));
        return n && t0[e] || (t3(function() {
          return null == o ? void 0 : o(c)
        }), r.forEach(function(t) {
          var e = t.eventName,
            n = t.isAsync,
            r = t.proxyEvent;
          n ? t1(c, e, r) : t5(c, e, r)
        })), n && (t0[e] = !0), c
      }
    })
  } catch (t) {
    t6(t)
  }
}

function t3(t) {
  try {
    t()
  } catch (t) {
    t6(t)
  }
}

function t6(t) {
  V({
    log_type: w.PROXY_ERROR,
    message: null == t ? void 0 : t.message,
    err_stack: null == t ? void 0 : t.stack
  })
}
var t4 = (ei = !1, function() {
    ei || (ei = !0, t1(wx, "login", function(t) {
      "success" === t && tR.publish(tO)
    }), t5(wx, "onAddToFavorites", function() {
      tR.publish(tL)
    }), t5(wx, "onShareTimeline", function() {
      tR.publish(tI, {
        target: "TIME_LINE",
        trigger: "MENU"
      })
    }), t5(wx, "onShareAppMessage", function() {
      tR.publish(tI, {
        target: "APP_MESSAGE",
        trigger: "MENU"
      })
    }), t5(wx, "shareAppMessage", function() {
      tR.publish(tI, {
        target: "APP_MESSAGE",
        trigger: "BUTTON"
      })
    }), t2(wx, "createGameClubButton", !1, [{
      isAsync: !1,
      eventName: "onTap",
      proxyEvent: function() {
        tR.publish(tC)
      }
    }], function() {
      tR.publish(tx)
    }), t2(wx, "getGameServerManager", !0, [{
      isAsync: !0,
      eventName: "createRoom",
      proxyEvent: function(t) {
        "success" === t && tR.publish("CREATE_GAME_ROOM")
      }
    }, {
      isAsync: !0,
      eventName: "joinRoom",
      proxyEvent: function(t) {
        "success" === t && tR.publish(tw)
      }
    }]), t1(wx, "requestMidasPayment", function(t, e) {
      tR.publish(tN, {
        status: "success" === t ? "SUCCESS" : "FAIL",
        quantity: (null == e ? void 0 : e.buyQuantity) || 0,
        mode: (null == e ? void 0 : e.mode) || "",
        platform: (null == e ? void 0 : e.platform) || "",
        no: (null == e ? void 0 : e.outTradeNo) || "",
        payType: "Midas"
      })
    }, function(t) {
      tR.publish(tD, {
        quantity: (null == t ? void 0 : t.buyQuantity) || 0,
        mode: (null == t ? void 0 : t.mode) || "",
        platform: (null == t ? void 0 : t.platform) || "",
        no: (null == t ? void 0 : t.outTradeNo) || "",
        payType: "Midas"
      })
    }), t1(wx, "requestMidasPaymentGameItem", function(t, e) {
      var n = (e || {}).signData;
      tR.publish(tN, {
        status: "success" === t ? "SUCCESS" : "FAIL",
        quantity: (null == n ? void 0 : n.buyQuantity) || 0,
        mode: (null == n ? void 0 : n.mode) || "",
        platform: (null == n ? void 0 : n.platform) || "",
        no: (null == n ? void 0 : n.outTradeNo) || "",
        p: (null == n ? void 0 : n.goodsPrice) || 0,
        productId: (null == n ? void 0 : n.productId) || "",
        payType: "MidasGameItem"
      })
    }, function(t) {
      var e = (t || {}).signData;
      tR.publish(tD, {
        quantity: (null == e ? void 0 : e.buyQuantity) || 0,
        mode: (null == e ? void 0 : e.mode) || "",
        platform: (null == e ? void 0 : e.platform) || "",
        no: (null == e ? void 0 : e.outTradeNo) || "",
        p: (null == e ? void 0 : e.goodsPrice) || 0,
        productId: (null == e ? void 0 : e.productId) || "",
        payType: "MidasGameItem"
      })
    }))
  }),
  t8 = function() {
    function t() {
      h(this, t)
    }
    return y(t, null, [{
      key: "isEmpty",
      value: function(t) {
        return null == t || "string" == typeof t && "" === t.trim()
      }
    }, {
      key: "format",
      value: function(t) {
        for (var e = arguments.length, n = Array(e > 1 ? e - 1 : 0), r = 1; r < e; r++) n[r - 1] = arguments[r];
        return t.replace(/\${(\d+)}/g, function(t, e) {
          return n[e]
        })
      }
    }, {
      key: "customStringify",
      value: function(t) {
        var e = [];
        try {
          return JSON.stringify(t, function(t, r) {
            if (void 0 === r) return "undefined";
            if ("object" == v(r) && null !== r) {
              if (-1 !== e.indexOf(r)) return "[Circular]";
              e.push(r)
            }
            return "bigint" == (void 0 === r ? "undefined" : n._(r)) ? r.toString() : r
          })
        } catch (t) {
          return "[Param Error]"
        }
      }
    }]), t
  }(),
  t7 = /^([a-zA-Z][a-zA-Z\d_]{0,63})$/i,
  t9 = /^ams_reserved_(.*)/i,
  et = function() {
    function t() {
      h(this, t)
    }
    return y(t, null, [{
      key: "validateActionType",
      value: function(e) {
        return t8.isEmpty(e) ? (tc.error(t.ERROR_ACTION_TYPE_NULL), !1) : !!t7.test(e) || (tc.error(t.ERROR_ACTION_TYPE_INVALID), !1)
      }
    }, {
      key: "validateActionParam",
      value: function(e) {
        if (!e) return !0;
        if (!z(e)) return tc.error(t.ERROR_ACTION_PARAM_IS_NOT_OBJECT), !1;
        for (var n in e) {
          if (t8.isEmpty(n)) return tc.error(t.ERROR_ACTION_PARAM_KEY_NULL), !1;
          if (!t7.test(n)) return tc.error(t.ERROR_ACTION_PARAM_KEY_INVALID), !1;
          t9.test(n) && tc.warn(t.WARN_ACTION_PARAM_KEY_RESERVED);
          var r = e[n];
          if (!t.isValidValue(r)) return tc.error(t8.format(t.ERROR_ACTION_PARAM_VALUE_INVALID, n, r)), !1;
          if ($(r)) {
            if (!t.isValidArrayValue(r)) {
              for (var o = 0; o < r.length; o++) tc.error(t8.format(t.ERROR_ACTION_PARAM_VALUE_ARRAY_INVALID, n, t8.customStringify(r), o, r[o]));
              return !1
            }
            if (!t.checkArrayElementTypes(r)) return tc.error(t.ERROR_ACTION_PARAM_VALUE_ARRAY_TYPE_UNUNIQUE), !1
          }
        }
        return !0
      }
    }, {
      key: "isValidValue",
      value: function(t) {
        return null == t || "string" == typeof t || "number" == typeof t || "boolean" == typeof t || $(t)
      }
    }, {
      key: "isValidArrayValue",
      value: function(t) {
        for (var e = 0; e < t.length; e++) {
          var n = t[e];
          if ("string" != typeof n && "number" != typeof n && "boolean" != typeof n) return !1
        }
        return !0
      }
    }, {
      key: "checkArrayElementTypes",
      value: function(t) {
        if (!t || t.length <= 1) return !0;
        for (var e = v(t[0]), n = 1; n < t.length; n++)
          if (v(t[n]) !== e) return !1;
        return !0
      }
    }]), t
  }();
et.ERROR_ACTION_TYPE_NULL = "在track方法中，action_type参数不能为空！", et.ERROR_ACTION_TYPE_INVALID = "在track方法中，action_type参数只能包含字母、数字和下划线，且只能以字母开头，长度不能超过64个字符！", et.ERROR_ACTION_PARAM_KEY_NULL = "在track方法中，action_param参数的key不能为空！", et.ERROR_ACTION_PARAM_KEY_INVALID = "在track方法中，action_param参数的key只能包含字母、数字和下划线，且不能以数字开头，长度不能超过64个字符！", et.WARN_ACTION_PARAM_KEY_RESERVED = "SDK内部预留参数的key均以'ams_reserved_'开头，该参数的值会被SDK内部覆盖，请不要使用！", et.ERROR_ACTION_PARAM_VALUE_INVALID = "在track方法中，action_param参数的value必须是String/Number/Boolean/Array中的一种！[key=${0}, value=${1}]", et.ERROR_ACTION_PARAM_VALUE_ARRAY_INVALID = "在track方法中，如果action_param参数中的某个元素的value是Array，那么这个Array中的每个元素必须是String/Number/Boolean中的一种！[key=${0}, value=${1}, 数组的第${2}个元素为${3}]", et.ERROR_ACTION_PARAM_VALUE_ARRAY_TYPE_UNUNIQUE = "在track方法中，如果action_param参数中的某个元素的value是Array，那么这个Array中所有元素的类型必须是同一种！", et.ERROR_ACTION_PARAM_IS_NOT_OBJECT = "action_param 参数不是Object";
var ee = {
  exports: {}
};
! function(t) {
  function e(t, e) {
    var n = (65535 & t) + (65535 & e);
    return (t >> 16) + (e >> 16) + (n >> 16) << 16 | 65535 & n
  }

  function n(t, n, r, o, i, a) {
    var u;
    return e((u = e(e(n, t), e(o, a))) << i | u >>> 32 - i, r)
  }

  function r(t, e, r, o, i, a, u) {
    return n(e & r | ~e & o, t, e, i, a, u)
  }

  function o(t, e, r, o, i, a, u) {
    return n(e & o | r & ~o, t, e, i, a, u)
  }

  function i(t, e, r, o, i, a, u) {
    return n(e ^ r ^ o, t, e, i, a, u)
  }

  function a(t, e, r, o, i, a, u) {
    return n(r ^ (e | ~o), t, e, i, a, u)
  }

  function u(t, n) {
    t[n >> 5] |= 128 << n % 32, t[14 + (n + 64 >>> 9 << 4)] = n;
    var u, c, s, l, d, f = 1732584193,
      p = -271733879,
      v = -1732584194,
      h = 271733878;
    for (u = 0; u < t.length; u += 16) c = f, s = p, l = v, d = h, f = r(f, p, v, h, t[u], 7, -680876936), h = r(h, f, p, v, t[u + 1], 12, -389564586), v = r(v, h, f, p, t[u + 2], 17, 606105819), p = r(p, v, h, f, t[u + 3], 22, -1044525330), f = r(f, p, v, h, t[u + 4], 7, -176418897), h = r(h, f, p, v, t[u + 5], 12, 1200080426), v = r(v, h, f, p, t[u + 6], 17, -1473231341), p = r(p, v, h, f, t[u + 7], 22, -45705983), f = r(f, p, v, h, t[u + 8], 7, 1770035416), h = r(h, f, p, v, t[u + 9], 12, -1958414417), v = r(v, h, f, p, t[u + 10], 17, -42063), p = r(p, v, h, f, t[u + 11], 22, -1990404162), f = r(f, p, v, h, t[u + 12], 7, 1804603682), h = r(h, f, p, v, t[u + 13], 12, -40341101), v = r(v, h, f, p, t[u + 14], 17, -1502002290), f = o(f, p = r(p, v, h, f, t[u + 15], 22, 1236535329), v, h, t[u + 1], 5, -165796510), h = o(h, f, p, v, t[u + 6], 9, -1069501632), v = o(v, h, f, p, t[u + 11], 14, 643717713), p = o(p, v, h, f, t[u], 20, -373897302), f = o(f, p, v, h, t[u + 5], 5, -701558691), h = o(h, f, p, v, t[u + 10], 9, 38016083), v = o(v, h, f, p, t[u + 15], 14, -660478335), p = o(p, v, h, f, t[u + 4], 20, -405537848), f = o(f, p, v, h, t[u + 9], 5, 568446438), h = o(h, f, p, v, t[u + 14], 9, -1019803690), v = o(v, h, f, p, t[u + 3], 14, -187363961), p = o(p, v, h, f, t[u + 8], 20, 1163531501), f = o(f, p, v, h, t[u + 13], 5, -1444681467), h = o(h, f, p, v, t[u + 2], 9, -51403784), v = o(v, h, f, p, t[u + 7], 14, 1735328473), f = i(f, p = o(p, v, h, f, t[u + 12], 20, -1926607734), v, h, t[u + 5], 4, -378558), h = i(h, f, p, v, t[u + 8], 11, -2022574463), v = i(v, h, f, p, t[u + 11], 16, 1839030562), p = i(p, v, h, f, t[u + 14], 23, -35309556), f = i(f, p, v, h, t[u + 1], 4, -1530992060), h = i(h, f, p, v, t[u + 4], 11, 1272893353), v = i(v, h, f, p, t[u + 7], 16, -155497632), p = i(p, v, h, f, t[u + 10], 23, -1094730640), f = i(f, p, v, h, t[u + 13], 4, 681279174), h = i(h, f, p, v, t[u], 11, -358537222), v = i(v, h, f, p, t[u + 3], 16, -722521979), p = i(p, v, h, f, t[u + 6], 23, 76029189), f = i(f, p, v, h, t[u + 9], 4, -640364487), h = i(h, f, p, v, t[u + 12], 11, -421815835), v = i(v, h, f, p, t[u + 15], 16, 530742520), f = a(f, p = i(p, v, h, f, t[u + 2], 23, -995338651), v, h, t[u], 6, -198630844), h = a(h, f, p, v, t[u + 7], 10, 1126891415), v = a(v, h, f, p, t[u + 14], 15, -1416354905), p = a(p, v, h, f, t[u + 5], 21, -57434055), f = a(f, p, v, h, t[u + 12], 6, 1700485571), h = a(h, f, p, v, t[u + 3], 10, -1894986606), v = a(v, h, f, p, t[u + 10], 15, -1051523), p = a(p, v, h, f, t[u + 1], 21, -2054922799), f = a(f, p, v, h, t[u + 8], 6, 1873313359), h = a(h, f, p, v, t[u + 15], 10, -30611744), v = a(v, h, f, p, t[u + 6], 15, -1560198380), p = a(p, v, h, f, t[u + 13], 21, 1309151649), f = a(f, p, v, h, t[u + 4], 6, -145523070), h = a(h, f, p, v, t[u + 11], 10, -1120210379), v = a(v, h, f, p, t[u + 2], 15, 718787259), p = a(p, v, h, f, t[u + 9], 21, -343485551), f = e(f, c), p = e(p, s), v = e(v, l), h = e(h, d);
    return [f, p, v, h]
  }

  function c(t) {
    var e, n = "",
      r = 32 * t.length;
    for (e = 0; e < r; e += 8) n += String.fromCharCode(t[e >> 5] >>> e % 32 & 255);
    return n
  }

  function s(t) {
    var e, n = [];
    for (n[(t.length >> 2) - 1] = void 0, e = 0; e < n.length; e += 1) n[e] = 0;
    var r = 8 * t.length;
    for (e = 0; e < r; e += 8) n[e >> 5] |= (255 & t.charCodeAt(e / 8)) << e % 32;
    return n
  }

  function l(t) {
    var e, n, r = "0123456789abcdef",
      o = "";
    for (n = 0; n < t.length; n += 1) o += r.charAt((e = t.charCodeAt(n)) >>> 4 & 15) + r.charAt(15 & e);
    return o
  }

  function d(t) {
    return unescape(encodeURIComponent(t))
  }

  function f(t) {
    var e;
    return c(u(s(e = d(t)), 8 * e.length))
  }

  function p(t, e) {
    return function(t, e) {
      var n, r, o = s(t),
        i = [],
        a = [];
      for (i[15] = a[15] = void 0, o.length > 16 && (o = u(o, 8 * t.length)), n = 0; n < 16; n += 1) i[n] = 909522486 ^ o[n], a[n] = 1549556828 ^ o[n];
      return r = u(i.concat(s(e)), 512 + 8 * e.length), c(u(a.concat(r), 640))
    }(d(t), d(e))
  }

  function v(t, e, n) {
    return e ? n ? p(e, t) : l(p(e, t)) : n ? f(t) : l(f(t))
  }
  ee.exports ? ee.exports = v : t.md5 = v
}(tF);
var en = tj(ee.exports),
  er = "function" == typeof btoa,
  eo = "function" == typeof Buffer;
"function" == typeof TextDecoder && new TextDecoder;
var ei, ea, eu = "function" == typeof TextEncoder ? new TextEncoder : void 0,
  ec = Array.prototype.slice.call("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=");
ea = {}, ec.forEach(function(t, e) {
  return ea[t] = e
});
var es = String.fromCharCode.bind(String);
"function" == typeof Uint8Array.from && Uint8Array.from.bind(Uint8Array);
var el = er ? function(t) {
    return btoa(t)
  } : eo ? function(t) {
    return Buffer.from(t, "binary").toString("base64")
  } : function(t) {
    for (var e, n, r, o, i = "", a = t.length % 3, u = 0; u < t.length;) {
      if ((n = t.charCodeAt(u++)) > 255 || (r = t.charCodeAt(u++)) > 255 || (o = t.charCodeAt(u++)) > 255) throw TypeError("invalid character found");
      i += ec[(e = n << 16 | r << 8 | o) >> 18 & 63] + ec[e >> 12 & 63] + ec[e >> 6 & 63] + ec[63 & e]
    }
    return a ? i.slice(0, a - 3) + "===".substring(a) : i
  },
  ed = eo ? function(t) {
    return Buffer.from(t).toString("base64")
  } : function(t) {
    for (var e = [], n = 0, r = t.length; n < r; n += 4096) e.push(es.apply(null, t.subarray(n, n + 4096)));
    return el(e.join(""))
  },
  ef = function(t) {
    if (t.length < 2) return (e = t.charCodeAt(0)) < 128 ? t : e < 2048 ? es(192 | e >>> 6) + es(128 | 63 & e) : es(224 | e >>> 12 & 15) + es(128 | e >>> 6 & 63) + es(128 | 63 & e);
    var e = 65536 + 1024 * (t.charCodeAt(0) - 55296) + (t.charCodeAt(1) - 56320);
    return es(240 | e >>> 18 & 7) + es(128 | e >>> 12 & 63) + es(128 | e >>> 6 & 63) + es(128 | 63 & e)
  },
  ep = /[\uD800-\uDBFF][\uDC00-\uDFFFF]|[^\x00-\x7F]/g,
  ev = eo ? function(t) {
    return Buffer.from(t, "utf8").toString("base64")
  } : eu ? function(t) {
    return ed(eu.encode(t))
  } : function(t) {
    return el(t.replace(ep, ef))
  },
  eh = Object.defineProperty,
  e_ = Object.getOwnPropertyDescriptor,
  ey = function(t, e, n, r) {
    for (var o, i = r > 1 ? void 0 : r ? e_(e, n) : e, a = t.length - 1; a >= 0; a--)(o = t[a]) && (i = (r ? o(e, n, i) : o(i)) || i);
    return r && i && eh(e, n, i), i
  },
  eg = function() {
    function t(e) {
      var n = this;
      h(this, t), this.cgiBatchSize = x.cgiBatchSize, this.reportThreshold = x.reportThreshold, this.reportDelay = x.reportDelay, this.triggerExecuteSend = function(t) {
        var e, n = arguments.length > 1 && void 0 !== arguments[1] ? arguments[1] : 0,
          r = [];
        return function() {
          for (var o = arguments.length, i = Array(o), a = 0; a < o; a++) i[a] = arguments[a];
          return clearTimeout(e), e = setTimeout(function() {
            var e = t.apply(void 0, i);
            r.forEach(function(t) {
              return t(e)
            }), r = []
          }, n), new Promise(function(t) {
            return r.push(t)
          })
        }
      }(function() {
        n.executeSend()
      }, 1e3 * this.reportDelay), this.inspectDelay = x.inspectDelay, this.inspectTimer = void 0, this.isNeedContinueSend = !1, this.getBaseInfo = e.getBaseInfo, this.reportLog = e.reportLog, this.queueManager = e.queueManager, this.configManager = e.configManager, this.onReportComplete = e.onReportComplete, this.onReportFail = e.onReportFail, this.flushSend(), this.startInspectTimer()
    }
    return y(t, [{
      key: "batchSend",
      value: function() {
        var t, e = this.queueManager.getReportableActions(this.reportThreshold);
        if (e.length >= this.reportThreshold) this.executeSend();
        else {
          var n = (null == (t = this.configManager) ? void 0 : t.getRealTimeActionList()) || x.realTimeActionList;
          e.some(function(t) {
            return n.indexOf(t.action_type) > -1 && !t.is_retry
          }) ? this.executeSend() : this.triggerExecuteSend()
        }
        this.startInspectTimer()
      }
    }, {
      key: "flushSend",
      value: function() {
        this.executeSend()
      }
    }, {
      key: "executeSend",
      value: function() {
        var e = this;
        if (!ts.hasDirectGameMask) {
          if (t.currentRequestCount >= t.requestConcurrency) this.isNeedContinueSend = !0;
          else {
            this.isNeedContinueSend = !1;
            var n = (t.requestConcurrency - t.currentRequestCount) * this.cgiBatchSize,
              r = this.queueManager.getReportableActions(n),
              o = this.getBaseInfo();
            if (o.openid || o.unionid || (void 0, r = r.filter(function(t) {
                return null == t ? void 0 : t.ad_trace_id
              })), !(r.length <= 0)) {
              n < this.queueManager.getReportableActionsLength() && (this.isNeedContinueSend = !0), t.currentRequestCount += Math.ceil(r.length / this.cgiBatchSize);
              for (var i = [], a = 0; a < r.length; a += this.cgiBatchSize) {
                var u = this.generateActionReportParams(r.slice(a, a + this.cgiBatchSize));
                i.push(this.report(u))
              }
              Promise.all(i).then(function(t) {
                var n = t.some(function(t) {
                  return t >= 0
                });
                e.isNeedContinueSend && n && e.executeSend()
              }).catch(function(t) {
                tc.error(t), e.reportLog({
                  message: "executeSend catch: ".concat(t.message),
                  log_type: w.JS_RUN_ERROR,
                  err_stack: t.stack
                })
              })
            }
          }
        }
      }
    }, {
      key: "generateActionReportParams",
      value: function(t) {
        var e = [],
          n = [],
          r = this.getBaseInfo();
        return t.forEach(function(t) {
          n.push(t.action_id);
          var r = Object.assign({}, t);
          delete r.inner_status, e.push(r)
        }), {
          data: {
            info: r,
            actions: e
          },
          actionIdList: n
        }
      }
    }, {
      key: "dealSuccessData",
      value: function(t, e, n) {
        [51001, 51003].indexOf(null == t ? void 0 : t.code) > -1 ? this.queueManager.updateActionsForReportFail(e) : this.queueManager.removeActions(e), 0 !== (null == t ? void 0 : t.code) && (this.reportLog({
          log_type: w.REQUEST_ERROR,
          code: null == t ? void 0 : t.code,
          message: "trace_id: ".concat(null == t ? void 0 : t.trace_id, "，msg: ").concat(null == t ? void 0 : t.message)
        }), tc.error("上报失败：", t)), this.doTrackCallbackFn(this.onReportComplete, t, n), -1 === [0, 51001, 51003].indexOf(null == t ? void 0 : t.code) && this.doTrackCallbackFn(this.onReportFail, t, n)
      }
    }, {
      key: "dealFailData",
      value: function(t, e, n) {
        this.queueManager.updateActionsForReportFail(e), this.reportLog({
          log_type: w.REQUEST_ERROR,
          code: t.code,
          message: t.message
        }), tc.error("上报失败：", t), this.doTrackCallbackFn(this.onReportComplete, t, n)
      }
    }, {
      key: "report",
      value: function(e) {
        var n = this,
          r = e.data,
          o = e.actionIdList;
        return this.queueManager.updateActionsForReporting(o), tc.debug && (tc.info("上报行为类型: ", "【".concat(r.actions.map(function(t) {
          return t.action_type
        }).join("、"), "】")), tc.info("上报请求参数: ", r)), new Promise(function(e) {
          var i, a, u, c, s, l, d, f, p = Date.now();
          try {
            var h = function(t) {
                var e = "",
                  n = null == t ? void 0 : t.appid,
                  r = null == t ? void 0 : t.secret_key,
                  o = null == t ? void 0 : t.sdk_version,
                  i = null == t ? void 0 : t.timestamp;
                if (!(n && r && o && i && 32 === r.length)) return e;
                for (var a = en(o + n + i), u = 0; u < 32; u++) e += u % 2 == 0 ? r[u] : a[u];
                return e
              }({
                appid: null == (i = null == r ? void 0 : r.info) ? void 0 : i.appid,
                secret_key: null == (a = null == r ? void 0 : r.info) ? void 0 : a.secret_key,
                sdk_version: null == (u = null == r ? void 0 : r.info) ? void 0 : u.sdk_version,
                timestamp: p
              }),
              _ = function(t) {
                return arguments.length > 1 && void 0 !== arguments[1] && arguments[1] ? ev(t).replace(/=/g, "").replace(/[+\/]/g, function(t) {
                  return "+" == t ? "-" : "_"
                }) : ev(t)
              }(JSON.stringify(r));
            d = {
              "Client-Time": p,
              "Sign-Value": en(_ + (null == (c = null == r ? void 0 : r.info) ? void 0 : c.user_action_set_id) + (null == (s = null == r ? void 0 : r.info) ? void 0 : s.secret_key) + h),
              "Sign-Version": x.signVersion,
              "content-type": "text/plain;charset=UTF-8"
            }, f = _
          } catch (t) {
            d = {
              "Client-Time": p
            }, f = r, n.reportLog({
              log_type: w.SIGN_ERROR,
              message: "sign error msg: ".concat(null == t ? void 0 : t.message),
              err_stack: null == t ? void 0 : t.stack
            }), tc.error(t)
          }
          wx.request({
            url: "https://api.datanexus.qq.com/data-nexus-cgi/miniprogram",
            method: "POST",
            timeout: (null == (l = n.configManager) ? void 0 : l.getRequestTimeout()) || x.requestTimeout,
            header: d,
            data: f,
            success: function(i) {
              tc.devLog("上报接口返回码:", null == (a = null == i ? void 0 : i.data) ? void 0 : a.code);
              var a, u, c = (null == (u = null == i ? void 0 : i.header) ? void 0 : u["Server-Time"]) || -1;
              if (K.revise(c), t.currentRequestCount -= 1, 200 === (null == i ? void 0 : i.statusCode)) return n.dealSuccessData(null == i ? void 0 : i.data, o, r), void e((null == i ? void 0 : i.data).code);
              var s = "";
              try {
                s = "object" == v(null == i ? void 0 : i.data) ? JSON.stringify(null == i ? void 0 : i.data) : null == i ? void 0 : i.data
              } catch (t) {
                tc.error(t)
              }
              var l = {
                code: "number" == typeof(null == i ? void 0 : i.statusCode) ? -1 * i.statusCode : -888,
                message: "statusCode: ".concat(null == i ? void 0 : i.statusCode, ", data: ").concat(s)
              };
              n.dealFailData(l, o, r), e(l.code)
            },
            fail: function(i) {
              tc.devLog("上报失败:", i), t.currentRequestCount -= 1;
              var a = {
                code: "number" == typeof(null == i ? void 0 : i.errno) ? -1 * i.errno : -999,
                message: null == i ? void 0 : i.errMsg
              };
              n.dealFailData(a, o, r), e(a.code)
            }
          })
        })
      }
    }, {
      key: "startInspectTimer",
      value: function() {
        var e = this;
        clearTimeout(this.inspectTimer), this.inspectTimer = setTimeout(function() {
          t.currentRequestCount >= t.requestConcurrency && (t.currentRequestCount = t.requestConcurrency - 1), e.executeSend(), e.startInspectTimer()
        }, 1e3 * this.inspectDelay)
      }
    }, {
      key: "doTrackCallbackFn",
      value: function(t, e, n) {
        if ("function" == typeof t) try {
          for (var r = [], o = 0; o < n.actions.length; o++)
            if (!n.actions[o].is_sdk_auto_track) {
              var i = n.actions[o],
                a = i.action_type,
                u = i.action_param,
                c = i.action_id,
                s = i.action_time;
              r.push({
                action_type: a,
                action_param: u,
                action_id: c,
                action_time: s
              })
            } if (r.length) {
            var l = n.info,
              d = l.user_action_set_id,
              f = l.appid,
              p = l.openid,
              v = l.unionid,
              h = l.user_unique_id;
            t({
              code: null == e ? void 0 : e.code,
              message: null == e ? void 0 : e.message,
              data: {
                actions: r,
                info: {
                  user_action_set_id: d,
                  appid: f,
                  openid: p,
                  unionid: v,
                  user_unique_id: h
                }
              }
            })
          }
        } catch (t) {
          tc.error("返回上报回调数据异常：", t)
        }
      }
    }], [{
      key: "setRequestConcurrency",
      value: function(e) {
        "number" == typeof e ? e < 1 ? tc.error("网络请求最大并发量不能小于1") : e > 10 ? tc.error("网络请求最大并发量不能大于10") : t.requestConcurrency = e : tc.error("网络请求最大并发量需设置为数字")
      }
    }]), t
  }();
eg.currentRequestCount = 0, eg.requestConcurrency = x.requestConcurrency, ey([td], eg.prototype, "batchSend", 1), ey([td], eg.prototype, "flushSend", 1), ey([td], eg.prototype, "executeSend", 1);
var em = function() {
    function t() {
      h(this, t)
    }
    return y(t, [{
      key: "install",
      value: function(t, e) {
        var n = function(e) {
          tR.subscribe(e, function(e) {
            var n = arguments.length > 1 && void 0 !== arguments[1] ? arguments[1] : {};
            return function(r) {
              var i = arguments.length > 1 && void 0 !== arguments[1] ? arguments[1] : {};
              ts.hasDirectGameMask || ("ENTER_FOREGROUND" === e && (ts.activeDuration = Date.now()), t.track(e, Object.assign(n || {}, i, o(o({}, eC, !0), ex, r))))
            }
          }(e))
        };
        n(tT), n(tS), n(tE), n(tb), "all" === e && (n(tO), n(tL), n(tI), n(tx), n(tC), n("CREATE_GAME_ROOM"), n(tw), n(tD), n(tN))
      }
    }]), t
  }(),
  eA = function() {
    function t() {
      h(this, t), this.special_method_symbol = Symbol("special_method_symbol")
    }
    return y(t, [{
      key: "onPurchase",
      value: function(t) {
        return "number" != typeof t && tc.warn("付费金额需要为数字"), t <= 0 && tc.warn("付费金额需要大于0"), this.wrapTrack("PURCHASE", {
          value: t
        })
      }
    }, {
      key: "onEnterForeground",
      value: function() {
        return this.wrapTrack("ENTER_FOREGROUND")
      }
    }, {
      key: "onEnterBackground",
      value: function() {
        return this.wrapTrack("ENTER_BACKGROUND")
      }
    }, {
      key: "onAppStart",
      value: function() {
        return this.wrapTrack("START_APP")
      }
    }, {
      key: "onAppQuit",
      value: function() {
        return this.wrapTrack("APP_QUIT")
      }
    }, {
      key: "onAddToWishlist",
      value: function() {
        return this.wrapTrack("ADD_TO_WISHLIST")
      }
    }, {
      key: "wrapTrack",
      value: function(t, e) {
        return this.track(t, Object.assign(e || {}, o({}, this.special_method_symbol, 1)))
      }
    }]), t
  }(),
  eR = function(t) {
    c(n, eA);
    var e = l(n);

    function n() {
      return h(this, n), e.apply(this, arguments)
    }
    return y(n, [{
      key: "onRegister",
      value: function() {
        return this.wrapTrack("REGISTER")
      }
    }, {
      key: "onCreateRole",
      value: function(t) {
        return t && "string" != typeof t && tc.warn("角色名称需要为字符串"), this.wrapTrack("CREATE_ROLE", t ? {
          name: t
        } : {})
      }
    }, {
      key: "onTutorialFinish",
      value: function() {
        return this.wrapTrack("TUTORIAL_FINISH")
      }
    }]), n
  }(),
  ek = "（如果确认无误，请忽略该提示）",
  eS = (t = [], {
    requestActionList: function() {
      try {
        Q({
          conf_name: "data_nexus_common",
          conf_key: "action_types"
        }).then(function(e) {
          $(e) && (t = e)
        })
      } catch (t) {
        tc.error(t)
      }
    },
    getActionList: function() {
      return t
    }
  });

function eT(t) {
  try {
    t && !/^[a-zA-Z0-9_\-]+$/.test(t) && tc.warn("通过SDK上报的openid：".concat(t, "可能有误，请检查openid是否正确！").concat(ek))
  } catch (t) {
    tc.error(t)
  }
}
var eE = Object.defineProperty,
  eb = Object.getOwnPropertyDescriptor,
  eO = function(t, e, n, r) {
    for (var o, i = r > 1 ? void 0 : r ? eb(e, n) : e, a = t.length - 1; a >= 0; a--)(o = t[a]) && (i = (r ? o(e, n, i) : o(i)) || i);
    return r && i && eE(e, n, i), i
  },
  eI = Symbol("initializedInstance"),
  eC = Symbol("autoTrack"),
  ex = Symbol("actionTime"),
  ew = function(t) {
    c(n, eR);
    var e = l(n);

    function n(t) {
      if (h(this, n), (r = e.call(this)).env = "production", r.sdk_version = "1.5.7", r.sdk_name = "@dn-sdk/minigame", r.deviceInfo = {}, r.gameInfo = {}, r.session_id = "", r.log_id = 0, r.inited = !1, r.initErrMsg = "", null == wx || !wx.createCanvas) return r.initErrMsg = "不支持非微信小游戏中使用", tc.error(r.initErrMsg), d(r);
      if (n[eI].length >= x.maxSdkInstance) return r.initErrMsg = "初始化超过上限", tc.error(r.initErrMsg), d(r);
      var r, o, i, a, u, c, s, l = z(t) ? (function(t) {
          var e = ["user_action_set_id", "secret_key", "appid", "openid", "unionid", "user_unique_id", "auto_track", "auto_attr", "on_report_fail", "on_report_complete"];
          for (var n in t) e.includes(n) || tc.warn("Invalid property '".concat(n, "' found in config"))
        }(t), "number" != typeof t.user_action_set_id ? "user_action_set_id 参数需为 number 类型" : t.user_action_set_id <= 0 ? "user_action_set_id 参数需大于 0" : "string" != typeof t.secret_key ? "secret_key 参数需为 string 类型" : "" === t.secret_key.trim() ? "缺少 secret_key 参数" : 32 !== t.secret_key.length ? "secret_key 参数需为 32 位字符串" : "string" != typeof t.appid ? "appid 参数需为 string 类型" : "" !== t.appid.trim() || "缺少 appid") : "初始化参数需为 object 类型",
        p = B();
      if (!0 !== l) return r.initErrMsg = l, tc.error(l), d(r);
      var v = null == p ? void 0 : p.appId;
      if (v && v !== t.appid) return r.initErrMsg = "初始化传入的appid与当前小游戏appid不一致", tc.error(r.initErrMsg), d(r);
      r.config = t, ta(t, "auto_track") || (r.config.auto_track = x.autoTrack), r.openid = t.openid, r.unionid = t.unionid, r.user_unique_id = t.user_unique_id, r.onReportComplete = t.on_report_complete, r.onReportFail = t.on_report_fail, r.saveValidOpenidToStorage();
      var _ = t.user_action_set_id;
      return n[eI].includes(_) ? (r.initErrMsg = "同个数据源[".concat(_, "]只能初始化一次"), tc.error(r.initErrMsg), r.reportLog({
        log_type: w.JS_RUN_ERROR,
        message: r.initErrMsg
      })) : (r.reportLog = r.reportLog.bind(f(r)), r.getTrackBaseInfo = r.getTrackBaseInfo.bind(f(r)), ts.activeDuration = Date.now(), r.initDirectGameConfig(), r.deviceInfo = U(), r.gameInfo = tl(), r.session_id = tt(), r.queueManage = new tm({
        userActionSetId: _,
        maxLength: x.maxQueueLength,
        ogEvents: tk
      }), r.actionReporter = new eg({
        getBaseInfo: r.getTrackBaseInfo,
        reportLog: r.reportLog,
        queueManager: r.queueManage,
        configManager: tq,
        onReportComplete: r.onReportComplete,
        onReportFail: r.onReportFail
      }), r.inited = !0, n[eI].push(_), r.useAutoTrack(), r.addDirectGameStatusListener(), r.doReportOnEnterBackground(), "release" === (null == p ? void 0 : p.envVersion) ? tc.info("初始化成功") : (i = (o = {
        conf_name: "mini_game_sdk_common",
        conf_key: "version",
        sdk_version: r.sdk_version,
        default_download_url: "https://sr-home-1257214331.cos.ap-guangzhou.myqcloud.com/sdk/dn-sdk-minigame/dn-sdk-minigame.zip",
        fail_handler: function() {
          r.inited = !1
        }
      }).conf_name, a = o.conf_key, u = o.sdk_version, c = o.default_download_url, s = o.fail_handler, Q({
        conf_name: i,
        conf_key: a
      }).then(function(t) {
        if (z(t)) {
          var e = null == t ? void 0 : t.blackVersions,
            n = null == t ? void 0 : t.minVersion,
            r = null == t ? void 0 : t.bestVersion,
            o = null == t ? void 0 : t.downloadUrl,
            i = c;
          return o && /^https/.test(o) && (i = o), $(e) && (null == e ? void 0 : e.indexOf(u)) > -1 ? (null == s || s(), void tc.error("初始化失败！当前SDK版本存在兼容问题，请尽快升级至最新版！下载地址：".concat(i))) : n && 0 > ti(u, n) ? (null == s || s(), void tc.error("初始化失败！当前SDK版本过低，请尽快升级至最新版！下载地址：".concat(i))) : (r && 0 > ti(u, r) && tc.warn("新版本SDK已上线，强烈建议您升级至最新版，尽早享受新特性！下载地址：".concat(i)), void tc.info("初始化成功"))
        }
        tc.info("初始化成功")
      }).catch(function() {
        tc.info("初始化成功")
      }), eS.requestActionList(), eT(t.openid))), d(r)
    }
    return y(n, [{
      key: "getInitResult",
      value: function() {
        return {
          inited: this.inited,
          initErrMsg: this.initErrMsg
        }
      }
    }, {
      key: "track",
      value: function(t, e) {
        if (!this.inited || !this.queueManage) return tc.error("上报失败，请先完成初始化"), {
          code: 100,
          message: "未完成初始化或重复初始化导致初始化失败，请先完成初始化"
        };
        var n, r, o = et.validateActionType(t),
          i = et.validateActionParam(e);
        if (o && i) {
          this.openid || this.unionid || void 0;
          var u = x.actionParamMaxLength;
          if (JSON.stringify(e || {}).length > u) return tc.error("监测到超过".concat(u, "的上报日志：").concat(t, " ").concat(e)), {
            code: 102,
            message: "action_param 参数过大，不能超过 ".concat(u, " 字符")
          };
          var c = !(null == e || !e[eC]),
            s = this.createAction(t, e || {}, c);
          "release" !== (null == (n = B()) ? void 0 : n.envVersion) && function(t, e) {
            try {
              t.is_sdk_auto_track || (function(t) {
                try {
                  var e = eS.getActionList();
                  if (!e.includes(t)) {
                    var n, r = function(t, e) {
                      var n = "undefined" != typeof Symbol && t[Symbol.iterator] || t["@@iterator"];
                      if (!n) {
                        if (Array.isArray(t) || (n = a(t))) {
                          n && (t = n);
                          var r = 0,
                            o = function() {};
                          return {
                            s: o,
                            n: function() {
                              return r >= t.length ? {
                                done: !0
                              } : {
                                done: !1,
                                value: t[r++]
                              }
                            },
                            e: function(t) {
                              throw t
                            },
                            f: o
                          }
                        }
                        throw TypeError("Invalid attempt to iterate non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.")
                      }
                      var i, u = !0,
                        c = !1;
                      return {
                        s: function() {
                          n = n.call(t)
                        },
                        n: function() {
                          var t = n.next();
                          return u = t.done, t
                        },
                        e: function(t) {
                          c = !0, i = t
                        },
                        f: function() {
                          try {
                            u || null == n.return || n.return()
                          } finally {
                            if (c) throw i
                          }
                        }
                      }
                    }(e);
                    try {
                      for (r.s(); !(n = r.n()).done;) {
                        var o = n.value;
                        if (function(t, e) {
                            try {
                              if (0 === t.length) return e.length;
                              if (0 === e.length) return t.length;
                              for (var n = [], r = 0; r <= e.length; r++) n[r] = [r];
                              for (var o = 0; o <= t.length; o++) n[0][o] = o;
                              for (var i = 1; i <= e.length; i++)
                                for (var a = 1; a <= t.length; a++) e.charAt(i - 1) === t.charAt(a - 1) ? n[i][a] = n[i - 1][a - 1] : n[i][a] = Math.min(n[i - 1][a - 1] + 1, n[i][a - 1] + 1, n[i - 1][a] + 1);
                              return n[e.length][t.length]
                            } catch (t) {
                              tc.error(t)
                            }
                          }(o, t) <= parseInt((.3 * o.length).toString())) {
                          tc.warn("通过SDK上报的".concat(t, "行为名称可能有误，请检查该行为类型是否为腾讯广告提供的标准行为！").concat(ek));
                          break
                        }
                      }
                    } catch (t) {
                      r.e(t)
                    } finally {
                      r.f()
                    }
                  }
                } catch (t) {
                  tc.error(t)
                }
              }(t.action_type), "minigame" === e ? function(t, e) {
                var n, r, o;
                try {
                  ["PURCHASE", "ADD_TO_CART"].includes(t.action_type) && t.action_param && ta(t.action_param, "value") && ("number" != typeof(null == (n = t.action_param) ? void 0 : n.value) ? tc.warn("通过SDK上报的".concat(t.action_type, "行为携带的金额参数需要为数字！")) : (null == (r = t.action_param) ? void 0 : r.value) <= 0 ? tc.warn("通过SDK上报的".concat(t.action_type, "行为携带的金额参数需要大于0！")) : "minigame" === e && (null == (o = t.action_param) ? void 0 : o.value) < 100 && tc.warn("通过SDK上报的".concat(t.action_type, "行为携带的金额参数可能有误，金额的单位为‘分’，请检查金额是否正确！").concat(ek)))
                } catch (t) {
                  tc.error(t)
                }
              }(t, e) : "miniprogram" === e && function(t) {
                try {
                  var e = null == t ? void 0 : t.action_type,
                    n = (null == t ? void 0 : t.action_param) || {};
                  "PURCHASE" === e && ta(n, "value") && ("number" != typeof(null == n ? void 0 : n.value) ? tc.warn("通过SDK上报的".concat(e, "行为携带的金额参数需要为数字！")) : (null == n ? void 0 : n.value) <= 0 && tc.warn("通过SDK上报的".concat(e, "行为携带的金额参数需要大于0！")))
                } catch (t) {
                  tc.error(t)
                }
              }(t))
            } catch (t) {
              tc.error(t)
            }
          }(s, "minigame");
          var l = this.queueManage.addAction(s);
          return null == (r = this.actionReporter) || r.batchSend(), l
        }
        return {
          code: 101,
          message: "action_type 或 action_param 参数错误"
        }
      }
    }, {
      key: "flush",
      value: function() {
        var t;
        null == (t = this.actionReporter) || t.flushSend()
      }
    }, {
      key: "setOpenId",
      value: function(t) {
        if (t && "string" == typeof t) return this.openid = t, this.gameInfo.ad_trace_id && !P.getSync(I) && tR.publish("START_APP"), this.flush(), this.saveValidOpenidToStorage(), "release" !== (null == (e = B()) ? void 0 : e.envVersion) && eT(t), {
          code: 0,
          message: "成功"
        };
        var e, n = "openid 格式错误";
        return tc.error(n), {
          code: 101,
          message: n
        }
      }
    }, {
      key: "setUnionId",
      value: function(t) {
        if (t && "string" == typeof t) return this.unionid = t, this.flush(), {
          code: 0,
          message: "成功"
        };
        var e = "unionid 格式错误";
        return tc.error(e), {
          code: 101,
          message: e
        }
      }
    }, {
      key: "setUserUniqueId",
      value: function(t) {
        if (t && "string" == typeof t) return this.user_unique_id = t, {
          code: 0,
          message: "成功"
        };
        var e = "user_unique_id 格式错误";
        return tc.error(e), {
          code: 101,
          message: e
        }
      }
    }, {
      key: "doReportOnEnterBackground",
      value: function() {
        var t = this;
        wx.onHide(function() {
          var e, n;
          null == (e = t.actionReporter) || e.flushSend(), null == (n = t.queueManage) || n.reportLostNum()
        })
      }
    }, {
      key: "getTrackBaseInfo",
      value: function() {
        var t, e, n = B();
        return Object.assign({}, this.deviceInfo, (t = this.config, e = {}, ["user_action_set_id", "appid", "openid", "secret_key", "user_unique_id", "unionid"].forEach(function(n) {
          ta(t, n) && (e[n] = t[n])
        }), e), {
          local_id: F(),
          sdk_name: this.sdk_name,
          sdk_version: this.sdk_version,
          openid: this.openid || G(),
          unionid: this.unionid,
          user_unique_id: this.user_unique_id,
          inner_param: {
            app_env_version: n.envVersion,
            app_version: n.version
          }
        })
      }
    }, {
      key: "createAction",
      value: function(t, e) {
        var n = arguments.length > 2 && void 0 !== arguments[2] && arguments[2];
        null != e && e[eC] && delete e[eC];
        var r = Date.now();
        null != e && e[ex] && (r = null == e ? void 0 : e[ex], delete e[ex]);
        var o = {
          action_id: tt(),
          action_param: e,
          action_time: r,
          action_type: t,
          is_retry: !1,
          is_sdk_auto_track: n,
          retry_count: 0,
          revised_action_time: K.getRevisedcurrentTimeMillis(),
          log_id: ++this.log_id,
          session_id: this.session_id,
          pkg_channel_id: this.gameInfo.pkg_channel_id,
          source_scene: this.gameInfo.source_scene,
          network_type: j(),
          ad_trace_id: this.gameInfo.ad_trace_id,
          channel: this.getChannelByActionType(t)
        };
        return null != e && e[this.special_method_symbol] && (this.addActionInnerParam(o, "is_special_method", !0), delete e[this.special_method_symbol]), tq.getChannelClaimActionList().indexOf(t) > -1 && this.gameInfo.launch_options && this.addActionInnerParam(o, "launch_options", this.gameInfo.launch_options), o
      }
    }, {
      key: "addActionInnerParam",
      value: function(t, e, n) {
        t.inner_param && z(t.inner_param) ? t.inner_param[e] = n : t.inner_param = o({}, e, n)
      }
    }, {
      key: "getChannelByActionType",
      value: function(t) {
        var e = "";
        return tq.getChannelClaimActionList().indexOf(t) > -1 ? e = this.gameInfo.channel || "" : tq.getNoClaimActionList().indexOf(t) > -1 && (e = "UNKNOWN"), e
      }
    }, {
      key: "reportLog",
      value: function(t) {
        var e, n;
        V(Object.assign({
          user_action_set_id: null == (e = this.config) ? void 0 : e.user_action_set_id,
          appid: null == (n = this.config) ? void 0 : n.appid,
          session_id: this.session_id
        }, t))
      }
    }, {
      key: "useAutoTrack",
      value: function() {
        var t;
        if (null != (t = this.config) && t.auto_track) {
          var e = !0,
            n = P.getSync(b);
          (null == n ? void 0 : n.ap) === D ? e = !0 : (null == n ? void 0 : n.ap) === L && (e = !1), "devtools" === U().wx_platform && (e = !0), new em().install(this, e ? "all" : "lifecycle"), tU(), e && t4(), this.getAutoProxyRemoteConfig()
        }
      }
    }, {
      key: "getAutoProxyRemoteConfig",
      value: function() {
        var t, e, n, r = U();
        r.os && r.os_version && null != (e = this.config) && e.user_action_set_id && (t = {
          conf_name: "MG",
          conf_param: {
            user_action_set_id: null == (n = this.config) ? void 0 : n.user_action_set_id,
            sdk_version: this.sdk_version,
            os_type: (null == r ? void 0 : r.os) || "",
            os_version: tu(r.os_version),
            device_brand: (null == r ? void 0 : r.device_brand) || "",
            weixin_lib_version: (null == r ? void 0 : r.wx_lib_version) || "",
            weixin_version: (null == r ? void 0 : r.wx_version) || ""
          }
        }, new Promise(function(e) {
          wx.request({
            method: "POST",
            url: "https://api.datanexus.qq.com/data-nexus-config/v1/sdk/minigame/get",
            data: t,
            timeout: x.requestTimeout,
            success: function(t) {
              W(t, e, "minigame/get"), Y(t)
            },
            fail: function(t) {
              J(t, "minigame/get")
            }
          })
        })).then(function(t) {
          z(t) && P.setSync(b, t)
        })
      }
    }, {
      key: "saveValidOpenidToStorage",
      value: function() {
        var t;
        this.openid && (t = this.openid, /^[a-zA-Z0-9_-]{28,30}$/.test(t)) && P.setSync(I, this.openid)
      }
    }, {
      key: "initDirectGameConfig",
      value: function() {
        try {
          if (tc.log("wx.getDirectAdStatusSync方法是否存在：", wx.getDirectAdStatusSync), wx.getDirectAdStatusSync) {
            var t = wx.getDirectAdStatusSync();
            tc.log("wx.getDirectAdStatusSync方法返回的值info：", t), t.isInMask && t.isInDirectGameAd && (ts.hasDirectGameMask = !0, tc.log("SDK初始获取的直玩蒙层状态值：", ts.hasDirectGameMask))
          }
        } catch (t) {
          tc.log("获取直玩状态异常：", t)
        }
      }
    }, {
      key: "addDirectGameStatusListener",
      value: function() {
        var t = this;
        try {
          tc.log("wx.onDirectAdStatusChange方法是否存在：", wx.onDirectAdStatusChange), wx.onDirectAdStatusChange && wx.onDirectAdStatusChange(function(e) {
            var n = e.isInMask,
              r = e.isEndByAbnormal;
            tc.log("wx.onDirectAdStatusChange方法返回的值res：", e), tc.log("状态切换前，SDK的直玩蒙层状态值：", ts.hasDirectGameMask), ts.hasDirectGameMask && !n && (ts.hasDirectGameMask = !1, tc.log("状态切换后，SDK的直玩蒙层状态值：", ts.hasDirectGameMask), t.gameInfo.ad_trace_id && P.setSync(T, t.gameInfo.ad_trace_id), tR.publish("START_APP", {
              isEndByAbnormal: !!r
            }), tR.publish("ENTER_FOREGROUND"))
          })
        } catch (t) {
          tc.log("监听直玩状态异常：", t)
        }
      }
    }], [{
      key: "setRequestConcurrency",
      value: function(t) {
        eg.setRequestConcurrency(t)
      }
    }, {
      key: "setDebug",
      value: function(t) {
        tc.debug = t
      }
    }]), n
  }(),
  eN = exports.SDK = ew;
eN[eI] = [], eO([td], eN.prototype, "track", 1), eO([td, function(t, e, n) {
  var r = n.value;
  return n.value = function() {
    if (this.inited) {
      for (var t = arguments.length, e = Array(t), n = 0; n < t; n++) e[n] = arguments[n];
      return r.apply(this, e)
    }
    tc.error("上报失败，请先完成初始化")
  }, n
}], eN.prototype, "flush", 1), eO([td], eN.prototype, "setOpenId", 1), eO([td], eN.prototype, "setUnionId", 1), eO([td], eN.prototype, "setUserUniqueId", 1), eO([td], eN.prototype, "doReportOnEnterBackground", 1), eO([td], eN.prototype, "getTrackBaseInfo", 1), eO([td], eN.prototype, "useAutoTrack", 1), eO([td], eN.prototype, "initDirectGameConfig", 1), eO([td], eN.prototype, "addDirectGameStatusListener", 1);