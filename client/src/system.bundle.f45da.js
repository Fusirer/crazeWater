! function() {
  function e(e, t) {
    return (t || "") + " (SystemJS https://git.io/JvFET#" + e + ")"
  }
  var t, r = "undefined" != typeof Symbol,
    n = "undefined" != typeof self ? self : global;
  if ("undefined" != typeof document) {
    var i = document.querySelector("base[href]");
    i && (t = i.href)
  }
  if (!t && "undefined" != typeof location) {
    var o = (t = location.href.split("#")[0].split("?")[0]).lastIndexOf("/"); - 1 !== o && (t = t.slice(0, o + 1))
  }
  if (!t && "undefined" != typeof process) {
    var u = process.cwd();
    t = "file://" + ("/" === u[0] ? "" : "/") + u.replace(/\\/g, "/") + "/"
  }
  var l = /\\/g;

  function c(e, t) {
    if (-1 !== e.indexOf("\\") && (e = e.replace(l, "/")), "/" === e[0] && "/" === e[1]) return t.slice(0, t.indexOf(":") + 1) + e;
    if ("." === e[0] && ("/" === e[1] || "." === e[1] && ("/" === e[2] || 2 === e.length && (e += "/")) || 1 === e.length && (e += "/")) || "/" === e[0]) {
      var r, n = t.slice(0, t.indexOf(":") + 1);
      if (r = "/" === t[n.length + 1] ? "file:" !== n ? (r = t.slice(n.length + 2)).slice(r.indexOf("/") + 1) : t.slice(8) : t.slice(n.length + ("/" === t[n.length])), "/" === e[0]) return t.slice(0, t.length - r.length - 1) + e;
      for (var i = r.slice(0, r.lastIndexOf("/") + 1) + e, o = [], u = -1, c = 0; c < i.length; c++) - 1 !== u ? "/" === i[c] && (o.push(i.slice(u, c + 1)), u = -1) : "." === i[c] ? "." !== i[c + 1] || "/" !== i[c + 2] && c + 2 !== i.length ? "/" === i[c + 1] || c + 1 === i.length ? c += 1 : u = c : (o.pop(), c += 2) : u = c;
      return -1 !== u && o.push(i.slice(u)), t.slice(0, t.length - r.length) + o.join("")
    }
  }

  function s(e, t) {
    return c(e, t) || (-1 !== e.indexOf(":") ? e : c("./" + e, t))
  }

  function f(e, t, r, n, i) {
    for (var o in e) {
      var u = c(o, r) || o,
        l = e[o];
      if ("string" == typeof l) {
        var s = d(n, c(l, r) || l, i);
        s ? t[u] = s : p("W1", o, l)
      }
    }
  }

  function a(e, t, r) {
    var n;
    for (n in e.imports && f(e.imports, r.imports, t, r, null), e.scopes || {}) {
      var i = s(n, t);
      f(e.scopes[n], r.scopes[i] || (r.scopes[i] = {}), t, r, i)
    }
    for (n in e.depcache || {}) r.depcache[s(n, t)] = e.depcache[n];
    for (n in e.integrity || {}) r.integrity[s(n, t)] = e.integrity[n]
  }

  function v(e, t) {
    if (t[e]) return e;
    var r = e.length;
    do {
      var n = e.slice(0, r + 1);
      if (n in t) return n
    } while (-1 !== (r = e.lastIndexOf("/", r - 1)))
  }

  function h(e, t) {
    var r = v(e, t);
    if (r) {
      var n = t[r];
      if (null === n) return;
      if (!(e.length > r.length && "/" !== n[n.length - 1])) return n + e.slice(r.length);
      p("W2", r, n)
    }
  }

  function p(t, r, n, i) {
    console.warn(e(t, [n, r].join(", ")))
  }

  function d(e, t, r) {
    for (var n = e.scopes, i = r && v(r, n); i;) {
      var o = h(t, n[i]);
      if (o) return o;
      i = v(i.slice(0, i.lastIndexOf("/")), n)
    }
    return h(t, e.imports) || -1 !== t.indexOf(":") && t
  }
  var g = r && Symbol.toStringTag,
    y = r ? Symbol() : "@";

  function m() {
    this[y] = {}
  }
  var b, O = m.prototype;
  O.import = function(t, r) {
    var n = this;
    return Promise.resolve(n.prepareImport()).then(function() {
      return n.resolve(t, r)
    }).then(function(t) {
      var r = function t(r, n, i) {
        var o = r[y][n];
        if (o) return o;
        var u = [],
          l = Object.create(null);
        g && Object.defineProperty(l, g, {
          value: "Module"
        });
        var c = Promise.resolve().then(function() {
            return r.instantiate(n, i)
          }).then(function(t) {
            if (!t) throw Error(e(2, n));
            var i = t[1](function(e, t) {
              o.h = !0;
              var r = !1;
              if ("string" == typeof e) e in l && l[e] === t || (l[e] = t, r = !0);
              else {
                for (var n in e) t = e[n], n in l && l[n] === t || (l[n] = t, r = !0);
                e.__esModule && (l.__esModule = e.__esModule)
              }
              if (r)
                for (var i = 0; i < u.length; i++) {
                  var c = u[i];
                  c && c(l)
                }
              return t
            }, 2 === t[1].length ? {
              import: function(e) {
                return r.import(e, n)
              },
              meta: r.createContext(n)
            } : void 0);
            return o.e = i.execute || function() {}, [t[0], i.setters || []]
          }, function(e) {
            throw o.e = null, o.er = e, e
          }),
          s = c.then(function(e) {
            return Promise.all(e[0].map(function(i, o) {
              var u = e[1][o];
              return Promise.resolve(r.resolve(i, n)).then(function(e) {
                var i = t(r, e, n);
                return Promise.resolve(i.I).then(function() {
                  return u && (i.i.push(u), !i.h && i.I || u(i.n)), i
                })
              })
            })).then(function(e) {
              o.d = e
            })
          });
        return s.catch(function() {}), o = r[y][n] = {
          id: n,
          i: u,
          n: l,
          I: c,
          L: s,
          h: !1,
          d: void 0,
          e: void 0,
          er: void 0,
          E: void 0,
          C: void 0,
          p: void 0
        }
      }(n, t);
      return r.C || (r.C = (function e(t, r, n, i) {
        if (!i[r.id]) return i[r.id] = !0, Promise.resolve(r.L).then(function() {
          return r.p && null !== r.p.e || (r.p = n), Promise.all(r.d.map(function(r) {
            return e(t, r, n, i)
          }))
        }).catch(function(e) {
          if (r.er) throw e;
          throw r.e = null, e
        })
      })(n, r, r, {}).then(function() {
        return function e(t, r, n) {
          if (n[r.id]) return r.E;
          if (n[r.id] = !0, !r.e) {
            if (r.er) throw r.er;
            return r.E ? r.E : void 0
          }
          var i, o = r.e;
          if (r.e = null, r.d.forEach(function(o) {
              try {
                var u = e(t, o, n);
                u && (i = i || []).push(u)
              } catch (e) {
                throw r.er = e, e
              }
            }), i) return r.E = E.call(Promise.all(i).then(l), function() {
            r.E = null
          });
          var u = l();
          if (u) return r.E = E.call(u, function() {
            r.E = null
          });

          function l() {
            try {
              var e = o.call(w);
              if (e) return e = e.then(function() {
                r.C = r.n
              }, function(e) {
                throw r.er = e, e
              });
              r.C = r.n, r.L = r.I = void 0
            } catch (e) {
              throw r.er = e, e
            }
          }
        }(n, r, {})
      }).then(function() {
        return r.n
      }))
    })
  }, O.createContext = function(e) {
    var t = this;
    return {
      url: e,
      resolve: function(r, n) {
        return Promise.resolve(t.resolve(r, n || e))
      }
    }
  }, O.register = function(e, t) {
    b = [e, t]
  }, O.getRegister = function() {
    var e = b;
    return b = void 0, e
  };
  var w = Object.freeze(Object.create(null)),
    E = Promise.prototype.finally || function(e) {
      if ("function" != typeof e) return this.then(e, e);
      var t = this.constructor || Promise;
      return this.then(function(r) {
        return t.resolve(e()).then(function() {
          return r
        })
      }, function(r) {
        return t.resolve(e()).then(function() {
          throw r
        })
      })
    };
  n.System = new m;
  var P = "undefined" != typeof $global ? $global : "function" == typeof getApp ? getApp().GameGlobal : void 0,
    S = (void 0 !== P ? P.System : System).constructor.prototype;
  S.instantiate = function(e, t) {
    throw Error("Unable to instantiate ".concat(e, " from ").concat(t))
  };
  var x = "undefined" != typeof Symbol && Symbol.toStringTag;
  O.get = function(e) {
    var t = this[y][e];
    if (t && null === t.e && !t.E) return t.er ? null : t.n
  }, O.set = function(e, t) {
    x && "Module" === t[x] ? r = t : (r = Object.assign(Object.create(null), t), x && Object.defineProperty(r, x, {
      value: "Module"
    }));
    var r, n = Promise.resolve(r),
      i = this[y][e] || (this[y][e] = {
        id: e,
        i: [],
        h: !1,
        d: [],
        e: null,
        er: void 0,
        E: void 0
      });
    return !i.e && !i.E && (Object.assign(i, {
      n: r,
      I: void 0,
      L: void 0,
      C: n
    }), r)
  }, O.has = function(e) {
    return !!this[y][e]
  }, O.delete = function(e) {
    var t = this[y],
      r = t[e];
    if (!r || r.p && null !== r.p.e || r.E) return !1;
    var n = r.i;
    return r.d && r.d.forEach(function(e) {
        var t = e.i.indexOf(r); - 1 !== t && e.i.splice(t, 1)
      }), delete t[e],
      function() {
        var r = t[e];
        if (!r || !n || null !== r.e || r.E) return !1;
        n.forEach(function(e) {
          r.i.push(e), e(r.n)
        }), n = null
      }
  };
  var j = "undefined" != typeof Symbol && Symbol.iterator;
  O.entries = function() {
    var e, t, r = this,
      n = Object.keys(r[y]),
      i = 0,
      o = {
        next: function() {
          for (; void 0 !== (t = n[i++]) && void 0 === (e = r.get(t)););
          return {
            done: void 0 === t,
            value: void 0 !== t && [t, e]
          }
        }
      };
    return o[j] = function() {
      return this
    }, o
  };
  var R = t,
    I = {
      imports: {},
      scopes: {}
    };

  function M(e) {
    return function(t) {
      var r, n, i, o, u, l = this,
        c = ((n = t).startsWith("/") && (n = n.slice(1)), (i = function(e) {
          var t = I.imports;
          for (var r in t) {
            var n = t[r];
            if (n && (e === n || "no-schema:/".concat(e) === n)) return r
          }
          return null
        }(n)) && (n = i), l.registerRegistry && (r = l.registerRegistry[n]) && (l.registerRegistry[n] = null), r);
      if (c) return c;
      try {
        u = e(t)
      } catch (e) {
        return Promise.reject(e)
      }
      return (o = u) && "function" == typeof o.then ? new Promise(function(e) {
        return u.then(function() {
          e(l.getRegister())
        })
      }) : l.getRegister()
    }
  }

  function C(e, t) {
    var r = S.instantiate;
    S.instantiate = function(n, i) {
      var o = n.substr(0, e.length) === e ? n.substr(e.length) : null;
      return null === o ? r.call(this, n, i) : t.call(this, o, i)
    }
  }
  S.resolve = function(e, t) {
      return d(I, c(e, t = t || R) || e, t) || function(e, t) {
        throw Error("Unresolved id: ".concat(e, " from parentUrl: ").concat(t))
      }(e, t)
    }, S.prepareImport = function() {
      return Promise.resolve()
    }, S.warmup = function(e) {
      var t = e.pathname,
        r = e.importMap,
        n = e.importMapUrl,
        i = e.importMapList,
        o = e.defaultHandler,
        u = e.handlers,
        l = !0,
        s = !1,
        f = void 0;
      if (R = "no-schema:".concat(void 0 === t ? "/" : t), n && r && a(r, "no-schema:/".concat(n) || R, I), Array.isArray(i)) try {
        for (var v, h = i[Symbol.iterator](); !(l = (v = h.next()).done); l = !0) {
          var p, d, g = v.value;
          p = g.map, d = g.location, a(p, c(d, R) || d, I)
        }
      } catch (e) {
        s = !0, f = e
      } finally {
        try {
          l || null == h.return || h.return()
        } finally {
          if (s) throw f
        }
      }
      var y = !0,
        m = !1,
        b = void 0;
      if (o && C("no-schema:", M(o)), u) try {
        for (var O, w = Object.keys(u)[Symbol.iterator](); !(y = (O = w.next()).done); y = !0) {
          var E = O.value;
          C(E, M(u[E]))
        }
      } catch (e) {
        m = !0, b = e
      } finally {
        try {
          y || null == w.return || w.return()
        } finally {
          if (m) throw b
        }
      }
    },
    function(e) {
      var t = e.System;
      u(t);
      var r, n = t.constructor.prototype,
        i = t.constructor,
        o = function() {
          i.call(this), u(this)
        };

      function u(e) {
        e.registerRegistry = Object.create(null)
      }
      o.prototype = n, t.constructor = o;
      var l = n.register;
      n.register = function(e, t, n) {
        if ("string" != typeof e) return l.apply(this, arguments);
        var i = [t, n];
        return this.registerRegistry[e] = i, r || (r = i, Promise.resolve().then(function() {
          r = null
        })), l.apply(this, arguments)
      };
      var c = n.resolve;
      n.resolve = function(e, t) {
        try {
          return c.call(this, e, t)
        } catch (t) {
          if (e in this.registerRegistry) return e;
          throw t
        }
      };
      var s = n.instantiate;
      n.instantiate = function(e, t) {
        var r = this.registerRegistry[e];
        return r ? (this.registerRegistry[e] = null, r) : s.call(this, e, t)
      };
      var f = n.getRegister;
      n.getRegister = function() {
        var e = f.call(this),
          t = r || e;
        return r = null, t
      }
    }("undefined" != typeof self ? self : global)
}();