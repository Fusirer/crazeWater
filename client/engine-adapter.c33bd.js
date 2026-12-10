Object.defineProperty(exports, "__esModule", {
  value: !0
});
var e = require("@swc/runtime/_instanceof");
! function e(t, i, n) {
  function a(c, r) {
    if (!i[c]) {
      if (!t[c]) {
        var s = "function" == typeof require && require;
        if (!r && s) return s(c, !0);
        if (o) return o(c, !0);
        var l = Error("Cannot find module '" + c + "'");
        throw l.code = "MODULE_NOT_FOUND", l
      }
      var u = i[c] = {
        exports: {}
      };
      t[c][0].call(u.exports, function(e) {
        return a(t[c][1][e] || e)
      }, u, u.exports, e, t, i, n)
    }
    return i[c].exports
  }
  for (var o = "function" == typeof require && require, c = 0; c < n.length; c++) a(n[c]);
  return a
}({
  1: [function(e, t, i) {
    var n = e("./cache-manager"),
      a = window.fsUtils,
      o = a.fs,
      c = a.downloadFile,
      r = a.readText,
      s = a.readArrayBuffer,
      l = a.readJson,
      u = a.loadSubpackage,
      h = a.getUserDataPath,
      d = a.exists,
      f = /^https?:\/\/.*/,
      m = cc.assetManager.downloader,
      p = cc.assetManager.parser,
      _ = cc.assetManager.presets;
    m.maxConcurrency = 12, m.maxRequestsPerFrame = 64, _.scene.maxConcurrency = 12, _.scene.maxRequestsPerFrame = 64;
    var v = {},
      g = cc.sys;

    function y(t, i, n) {
      f.test(t) ? n && n(Error("Can not load remote scripts")) : (g.platform !== g.Platform.TAOBAO_CREATIVE_APP && e("../../../".concat(t)), n && n(null))
    }

    function b(e, t, i) {
      cc.AudioPlayer.load(e).then(function(t) {
        i(null, {
          player: t,
          url: e,
          duration: t.duration,
          type: t.type
        })
      }).catch(function(e) {
        i(e)
      })
    }

    function w(e, t, i, a, o) {
      c(e, null, i.header, a, function(a, c) {
        if (a) {
          o(a, null);
          return
        }
        t(c, i, function(t, a) {
          t || (n.tempFiles.add(e, c), n.cacheFile(e, c, i.cacheEnabled, i.__cacheBundleRoot__, !0)), o(t, a)
        })
      })
    }

    function C(e, t, i, a, o) {
      var c = function(e, t) {
        var i = !1,
          a = !1;
        if (e.startsWith(h())) i = !0;
        else if (f.test(e)) {
          if (!t.reload) {
            var o = n.cachedFiles.get(e);
            if (o) a = !0, e = o.url;
            else {
              var c = n.tempFiles.get(e);
              c && (i = !0, e = c)
            }
          }
        } else i = !0;
        return {
          url: e,
          inLocal: i,
          inCache: a
        }
      }(e, i);
      c.inLocal ? t(c.url, i, o) : c.inCache ? (n.updateLastTime(e), t(c.url, i, function(c, r) {
        if (c) {
          n.removeCache(e), console.warn("Read cache file failed: ".concat(e, ", message: ").concat(c.message, ", re-download from remote")), w(e, t, i, a, o);
          return
        }
        o(null, r)
      })) : w(e, t, i, a, o)
    }

    function E(e, t, i) {
      s(e, i)
    }

    function x(e, t, i) {
      r(e, i)
    }

    function F(e, t, i) {
      l(e, i)
    }

    function S(e, t, i) {
      C(e, F, t, t.onFileProgress, i)
    }

    function T(e, t, i) {
      i(null, __globalAdapter.loadFont(e) || "Arial")
    }

    function P(e, t, i) {
      d(e, function(t) {
        t ? i(null, e) : i(Error("file ".concat(e, " does not exist!")))
      })
    }

    function M(e, t, i) {
      C(e, P, t, t.onFileProgress, i)
    }
    g.platform === g.Platform.BAIDU_MINI_GAME && (e = __baiduRequire), g.platform === g.Platform.TAOBAO_MINI_GAME && (e = globalThis.__taobaoRequire);
    var k = p.parsePVRTex,
      z = function(e, t, i) {
        s(e, function(e, n) {
          if (e) return i(e);
          k(n, t, i)
        })
      },
      A = p.parsePKMTex,
      O = function(e, t, i) {
        s(e, function(e, n) {
          if (e) return i(e);
          A(n, t, i)
        })
      },
      B = p.parseASTCTex,
      I = function(e, t, i) {
        s(e, function(e, n) {
          if (e) return i(e);
          B(n, t, i)
        })
      },
      R = p.parsePlist,
      L = function(e, t, i) {
        r(e, function(e, n) {
          if (e) return i(e);
          R(n, t, i)
        })
      };
    m.downloadScript = y, m._downloadArrayBuffer = function(e, t, i) {
      C(e, E, t, t.onFileProgress, i)
    }, m._downloadJson = S, p.parsePVRTex = z, p.parsePKMTex = O, p.parseASTCTex = I, p.parsePlist = L, m.register({
      ".js": y,
      ".mp3": M,
      ".ogg": M,
      ".wav": M,
      ".m4a": M,
      ".png": M,
      ".jpg": M,
      ".bmp": M,
      ".jpeg": M,
      ".gif": M,
      ".ico": M,
      ".tiff": M,
      ".image": M,
      ".webp": M,
      ".pvr": M,
      ".pkm": M,
      ".astc": M,
      ".font": M,
      ".eot": M,
      ".ttf": M,
      ".woff": M,
      ".svg": M,
      ".ttc": M,
      ".txt": M,
      ".xml": M,
      ".vsh": M,
      ".fsh": M,
      ".atlas": M,
      ".tmx": M,
      ".tsx": M,
      ".plist": M,
      ".fnt": M,
      ".json": S,
      ".ExportJson": M,
      ".binary": M,
      ".bin": M,
      ".dbbin": M,
      ".skel": M,
      ".mp4": M,
      ".avi": M,
      ".mov": M,
      ".mpg": M,
      ".mpeg": M,
      ".rm": M,
      ".rmvb": M,
      bundle: function(t, i, a) {
        var r, s, l = cc.path.basename(t),
          d = cc.assetManager.downloader.bundleVers[l],
          p = i.version || cc.assetManager.downloader.bundleVers[l],
          _ = d ? "".concat(d, ".") : "";
        if (v[l]) {
          var y = g.platform === g.Platform.TAOBAO_MINI_GAME ? "".concat(l, "/config.").concat(_, "json") : "subpackages/".concat(l, "/config.").concat(_, "json");
          u(l, i.onFileProgress, function(e) {
            if (e) {
              a(e, null);
              return
            }
            S(y, i, function(e, t) {
              t && (g.platform === g.Platform.TAOBAO_MINI_GAME ? t.base = "".concat(l, "/") : t.base = "subpackages/".concat(l, "/")), a(e, t)
            })
          })
        } else f.test(t) || t.startsWith(h()) ? (s = t, r = "src/bundle-scripts/".concat(l, "/index.").concat(_, "js"), n.makeBundleFolder(l)) : -1 !== m.remoteBundles.indexOf(l) ? (s = "".concat(m.remoteServerAddress, "remote/").concat(l), r = "src/bundle-scripts/".concat(l, "/index.").concat(_, "js"), n.makeBundleFolder(l)) : (s = "assets/".concat(l), r = "assets/".concat(l, "/index.").concat(_, "js")), g.platform === g.Platform.TAOBAO_MINI_GAME ? e(r) : g.platform !== g.Platform.TAOBAO_CREATIVE_APP && e("./".concat(r)), i.__cacheBundleRoot__ = l, S("".concat(s, "/config.").concat(p ? "".concat(p, ".") : "", "json"), i, function(e, t) {
          if (e) {
            a && a(e);
            return
          }
          if (t.isZip) {
            var r, l, u, h = t.zipVersion;
            r = "".concat(s, "/res.").concat(h ? "".concat(h, ".") : "", "zip"), l = function(e, i) {
              if (e) {
                a && a(e);
                return
              }
              if (t.base = "".concat(i, "/res/"), g.platform === g.Platform.ALIPAY_MINI_GAME && g.os === g.OS.ANDROID) {
                var n = "".concat(i, "res/");
                o.accessSync({
                  path: n
                }).success && (t.base = n)
              }
              a && a(null, t)
            }, (u = n.cachedFiles.get(r)) ? (n.updateLastTime(r), l && l(null, u.url)) : f.test(r) ? c(r, null, i.header, i.onFileProgress, function(e, t) {
              if (e) {
                l && l(e);
                return
              }
              n.unzipAndCacheBundle(r, t, i.__cacheBundleRoot__, l)
            }) : n.unzipAndCacheBundle(r, r, i.__cacheBundleRoot__, l)
          } else t.base = "".concat(s, "/"), a && a(null, t)
        })
      },
      default: function(e, t, i) {
        C(e, x, t, t.onFileProgress, i)
      }
    }), p.register({
      ".png": m.downloadDomImage,
      ".jpg": m.downloadDomImage,
      ".bmp": m.downloadDomImage,
      ".jpeg": m.downloadDomImage,
      ".gif": m.downloadDomImage,
      ".ico": m.downloadDomImage,
      ".tiff": m.downloadDomImage,
      ".image": m.downloadDomImage,
      ".webp": m.downloadDomImage,
      ".pvr": z,
      ".pkm": O,
      ".astc": I,
      ".font": T,
      ".eot": T,
      ".ttf": T,
      ".woff": T,
      ".svg": T,
      ".ttc": T,
      ".mp3": b,
      ".ogg": b,
      ".wav": b,
      ".m4a": b,
      ".txt": x,
      ".xml": x,
      ".vsh": x,
      ".fsh": x,
      ".atlas": x,
      ".tmx": x,
      ".tsx": x,
      ".fnt": x,
      ".plist": L,
      ".binary": E,
      ".bin": E,
      ".dbbin": E,
      ".skel": E,
      ".ExportJson": F
    }), cc.assetManager.transformPipeline.append(function(e) {
      for (var t = e.output = e.input, i = 0, n = t.length; i < n; i++) {
        var a = t[i],
          o = a.options;
        if (a.config) o.__cacheBundleRoot__ = a.config.name;
        else {
          if ("bundle" === a.ext) continue;
          o.cacheEnabled = void 0 !== o.cacheEnabled && o.cacheEnabled
        }
        ".cconb" === a.ext ? a.url = a.url.replace(a.ext, ".bin") : ".ccon" === a.ext && (a.url = a.url.replace(a.ext, ".json"))
      }
    });
    var D = cc.assetManager.init;
    cc.assetManager.init = function(e) {
      D.call(cc.assetManager, e);
      var t = cc.settings.querySettings("assets", "subpackages");
      t && t.forEach(function(e) {
        return v[e] = "subpackages/".concat(e)
      }), n.init()
    }
  }, {
    "./cache-manager": 3
  }],
  2: [function(e, t, i) {
    ! function() {
      if (cc && cc.internal && cc.internal.EditBox) {
        var e = cc.internal.EditBox,
          t = cc.js,
          i = e.KeyboardReturnType,
          n = null,
          a = null;
        t.extend(o, e._EditBoxImpl), e._EditBoxImpl = o, Object.assign(o.prototype, {
          init: function(e) {
            if (!e) {
              cc.error("EditBox init failed");
              return
            }
            this._delegate = e
          },
          beginEditing: function() {
            var e = this;
            this._editing || this._ensureKeyboardHide(function() {
              var t = e._delegate;
              e._showKeyboard(), e._registerKeyboardEvent(), e._editing = !0, a = e, t._editBoxEditingDidBegan()
            })
          },
          endEditing: function() {
            this._hideKeyboard();
            var e = this._eventListeners;
            e.onKeyboardComplete && e.onKeyboardComplete()
          },
          _registerKeyboardEvent: function() {
            var e = this,
              t = this._delegate,
              i = this._eventListeners;
            i.onKeyboardInput = function(e) {
              t._string !== e.value && t._editBoxTextChanged(e.value)
            }, i.onKeyboardConfirm = function(i) {
              i && i.value ? t._editBoxEditingReturn(i.value) : t._editBoxEditingReturn();
              var n = e._eventListeners;
              n.onKeyboardComplete && n.onKeyboardComplete(i)
            }, i.onKeyboardComplete = function(i) {
              e._editing = !1, a = null, cc.sys.platform !== cc.sys.Platform.WECHAT_MINI_PROGRAM && e._unregisterKeyboardEvent(), i && i.value && i.value !== t.string && t._editBoxTextChanged(i.value), i && i.value ? t._editBoxEditingDidEnded(i.value) : t._editBoxEditingDidEnded()
            }, __globalAdapter.onKeyboardInput(i.onKeyboardInput), __globalAdapter.onKeyboardConfirm(i.onKeyboardConfirm), __globalAdapter.onKeyboardComplete(i.onKeyboardComplete)
          },
          _unregisterKeyboardEvent: function() {
            var e = this._eventListeners;
            e.onKeyboardInput && (__globalAdapter.offKeyboardInput(e.onKeyboardInput), e.onKeyboardInput = null), e.onKeyboardConfirm && (__globalAdapter.offKeyboardConfirm(e.onKeyboardConfirm), e.onKeyboardConfirm = null), e.onKeyboardComplete && (__globalAdapter.offKeyboardComplete(e.onKeyboardComplete), e.onKeyboardComplete = null)
          },
          _otherEditing: function() {
            return !!a && a !== this && a._editing
          },
          _ensureKeyboardHide: function(e) {
            var t = this._otherEditing();
            if (!t && !n) return e();
            n && clearTimeout(n), t && a.endEditing(), n = setTimeout(function() {
              n = null, e()
            }, 600)
          },
          _showKeyboard: function() {
            var t = this._delegate,
              n = t.inputMode === e.InputMode.ANY;
            __globalAdapter.showKeyboard({
              defaultValue: t.string,
              maxLength: t.maxLength < 0 ? 65535 : t.maxLength,
              multiple: n,
              confirmHold: !1,
              confirmType: function(e) {
                switch (e) {
                  case i.DEFAULT:
                  case i.DONE:
                    break;
                  case i.SEND:
                    return "send";
                  case i.SEARCH:
                    return "search";
                  case i.GO:
                    return "go";
                  case i.NEXT:
                    return "next"
                }
                return "done"
              }(t.returnType),
              success: function(e) {},
              fail: function(e) {
                cc.warn(e.errMsg)
              }
            })
          },
          _hideKeyboard: function() {
            __globalAdapter.hideKeyboard({
              success: function(e) {},
              fail: function(e) {
                cc.warn(e.errMsg)
              }
            })
          }
        })
      }

      function o() {
        this._delegate = null, this._editing = !1, this._eventListeners = {
          onKeyboardInput: null,
          onKeyboardConfirm: null,
          onKeyboardComplete: null
        }
      }
    }()
  }, {}],
  3: [function(t, i, n) {
    var a = window.fsUtils,
      o = a.getUserDataPath,
      c = a.readJsonSync,
      r = a.makeDirSync,
      s = a.writeFileSync,
      l = a.copyFile,
      u = a.downloadFile,
      h = a.deleteFile,
      d = a.rmdirSync,
      f = a.unzip,
      m = a.isOutOfStorage,
      p = a.getFileSize,
      _ = a.getFileSizeAsync,
      v = !1,
      g = null,
      y = !1,
      b = 0,
      w = /^https?:\/\/.*/;
    cc.assetManager.cacheManager = i.exports = {
      cacheDir: "gamecaches",
      cachedFileName: "cacheList.json",
      cacheEnabled: !0,
      autoClear: !0,
      cacheInterval: 500,
      deleteInterval: 500,
      writeFileInterval: 2e3,
      cacheSizeLimit: 838860800,
      outOfStorage: !1,
      totalCacheSize: 0,
      tempFiles: null,
      cachedFiles: null,
      cacheQueue: {},
      version: "1.0",
      getCache: function(e) {
        return this.cachedFiles.has(e) ? this.cachedFiles.get(e).url : ""
      },
      getTemp: function(e) {
        return this.tempFiles.has(e) ? this.tempFiles.get(e) : ""
      },
      init: function() {
        this.cacheDir = o() + "/" + this.cacheDir;
        var t = this.cacheDir + "/" + this.cachedFileName,
          i = c(t);
        if (e._(i, Error) || !i.version) {
          e._(i, Error) || d(this.cacheDir, !0), this.cachedFiles = new cc.AssetManager.Cache, r(this.cacheDir, !0);
          var n = s(t, JSON.stringify({
            files: this.cachedFiles._map,
            version: this.version
          }), "utf8");
          e._(n, Error) && m(n) && (console.warn("[cacheManager] storage is full while init, clear all caches, message: ".concat(n.message)), this.clearCache())
        } else this.cachedFiles = new cc.AssetManager.Cache(i.files);
        this.tempFiles = new cc.AssetManager.Cache, this.totalCacheSize = 0;
        var a = this;
        this.cachedFiles.forEach(function(e) {
          a.totalCacheSize += e.size || 0
        }), p || _ ? this._backfillSizes() : this._checkCacheSizeLimit()
      },
      updateLastTime: function(e) {
        this.cachedFiles.has(e) && (this.cachedFiles.get(e).lastTime = Date.now())
      },
      _write: function() {
        g = null;
        var t = s(this.cacheDir + "/" + this.cachedFileName, JSON.stringify({
          files: this.cachedFiles._map,
          version: this.version
        }), "utf8");
        e._(t, Error) && (m(t) ? (console.warn("[cacheManager] write cache list out of storage, evict LRU caches, message: ".concat(t.message)), this.outOfStorage = !0, this.autoClear && this.clearLRU(209715200)) : console.warn("[cacheManager] write cache list failed, message: ".concat(t.message)))
      },
      writeCacheFile: function() {
        g || (g = setTimeout(this._write.bind(this), this.writeFileInterval))
      },
      _cache: function() {
        v = !1;
        var t = this,
          i = "";
        for (var n in this.cacheQueue) {
          i = n;
          break
        }
        if (i) {
          var a = this.cacheQueue[i],
            o = a.srcUrl,
            c = a.isCopy,
            r = a.cacheBundleRoot,
            s = a.retried,
            h = Date.now().toString(),
            d = "";
          d = r ? "".concat(this.cacheDir, "/").concat(r, "/").concat(h).concat(b++).concat(cc.path.extname(i)) : "".concat(this.cacheDir, "/").concat(h).concat(b++).concat(cc.path.extname(i)), c ? l(o, d, f) : u(o, d, null, f)
        }

        function f(n) {
          var a = e._(n, Error) && m(n);
          if (a && (console.warn("[cacheManager] cache file out of storage: ".concat(i, ", message: ").concat(n.message)), t.outOfStorage = !0), n) {
            if (a && !s && t.autoClear) {
              t.cacheQueue[i] = {
                srcUrl: o,
                cacheBundleRoot: r,
                isCopy: c,
                retried: !0
              }, t.clearLRU(209715200);
              return
            }
          } else {
            var l = p ? p(d) : 0;
            t.totalCacheSize += l, t.cachedFiles.add(i, {
              bundle: r,
              url: d,
              lastTime: h,
              size: l
            }), t.writeCacheFile(), t._checkCacheSizeLimit(), !l && _ && _(d, function(e) {
              if (e > 0 && t.cachedFiles.has(i)) {
                var n = t.cachedFiles.get(i);
                n.size || (n.size = e, t.totalCacheSize += e, t.writeCacheFile(), t._checkCacheSizeLimit())
              }
            })
          }
          delete t.cacheQueue[i], cc.js.isEmptyObject(t.cacheQueue) || v || (v = !0, setTimeout(t._cache.bind(t), t.cacheInterval))
        }
      },
      cacheFile: function(e, t, i, n, a) {
        !(i = void 0 !== i ? i : this.cacheEnabled) || this.cacheQueue[e] || this.cachedFiles.has(e) || (this.cacheQueue[e] = {
          srcUrl: t,
          cacheBundleRoot: n,
          isCopy: a
        }, v || this.outOfStorage || (v = !0, setTimeout(this._cache.bind(this), this.cacheInterval)))
      },
      clearCache: function() {
        var e = this;
        d(this.cacheDir, !0), this.cachedFiles = new cc.AssetManager.Cache, r(this.cacheDir, !0), this.outOfStorage = !1, this.totalCacheSize = 0, clearTimeout(g), this._write(), cc.assetManager.bundles.forEach(function(t) {
          w.test(t.base) && e.makeBundleFolder(t.name)
        })
      },
      clearLRU: function(e) {
        if (!y) {
          y = !0;
          var t = [],
            i = this;
          this.cachedFiles.forEach(function(e, n) {
            i._isZipFile(n) && cc.assetManager.bundles.find(function(t) {
              return -1 !== t.base.indexOf(e.url)
            }) || t.push({
              originUrl: n,
              url: e.url,
              lastTime: e.lastTime,
              size: e.size || 0
            })
          }), t.sort(function(e, t) {
            return e.lastTime - t.lastTime
          });
          var n = Math.floor(t.length / 3);
          if (e > 0) {
            for (var a = 0, o = 0; o < n; o++) a += t[o].size;
            for (var c = n; c < t.length && a < e;) a += t[c].size, c++;
            n = c
          }
          if (t.length = n, 0 === t.length) {
            console.warn("[cacheManager] clearLRU: nothing evictable"), this._finishClearLRU();
            return
          }
          for (var r = 0, s = 0, l = t.length; s < l; s++) {
            var u = cc.assetManager.utils.getUuidFromURL(t[s].originUrl) + "@native";
            cc.assetManager._files.remove(u), this.cachedFiles.remove(t[s].originUrl), r += t[s].size
          }
          this.totalCacheSize = Math.max(0, this.totalCacheSize - r), console.warn("[cacheManager] clearLRU: evict ".concat(t.length, " files, freed ").concat((r / 1048576).toFixed(2), "MB known size, totalCacheSize ").concat((this.totalCacheSize / 1048576).toFixed(2), "MB")), clearTimeout(g), this._write(), setTimeout(function e() {
            var n = t.pop();
            i._isZipFile(n.originUrl) ? (d(n.url, !0), i._deleteFileCB()) : h(n.url, i._deleteFileCB.bind(i)), t.length > 0 ? setTimeout(e, i.deleteInterval) : i._finishClearLRU()
          }, this.deleteInterval)
        }
      },
      _finishClearLRU: function() {
        y = !1, cc.js.isEmptyObject(this.cacheQueue) || v || (v = !0, setTimeout(this._cache.bind(this), this.cacheInterval))
      },
      removeCache: function(e) {
        if (this.cachedFiles.has(e)) {
          var t = this.cachedFiles.remove(e),
            i = t.url;
          this.totalCacheSize = Math.max(0, this.totalCacheSize - (t.size || 0)), clearTimeout(g), this._write(), this._isZipFile(e) ? (d(i, !0), this._deleteFileCB()) : h(i, this._deleteFileCB.bind(this))
        }
      },
      _checkCacheSizeLimit: function() {
        if (!(this.cacheSizeLimit <= 0) && !(this.totalCacheSize <= this.cacheSizeLimit) && !y) {
          var e = this.totalCacheSize - Math.floor(.85 * this.cacheSizeLimit);
          console.warn("[cacheManager] cache size ".concat((this.totalCacheSize / 1048576).toFixed(2), "MB exceeds limit ").concat((this.cacheSizeLimit / 1048576).toFixed(0), "MB, evict oldest LRU caches to free ").concat((e / 1048576).toFixed(2), "MB")), this.clearLRU(e)
        }
      },
      _backfillSizes: function() {
        var e = this,
          t = [];
        if (this.cachedFiles.forEach(function(e, i) {
            e.size || t.push(i)
          }), 0 === t.length) {
          console.warn("[cacheManager] all ".concat(this.cachedFiles.count, " cache sizes known, totalCacheSize ").concat((this.totalCacheSize / 1048576).toFixed(2), "MB")), this._checkCacheSizeLimit();
          return
        }
        var i = "function" == typeof _,
          n = 0;

        function a() {
          e.totalCacheSize = 0, e.cachedFiles.forEach(function(t) {
            e.totalCacheSize += t.size || 0
          }), console.warn("[cacheManager] backfill cache sizes done, total ".concat(t.length, " files, totalCacheSize ").concat((e.totalCacheSize / 1048576).toFixed(2), "MB")), 0 === e.totalCacheSize && t.length > 0 && console.warn("[cacheManager] backfill finished but all sizes are 0, file size apis are unusable on this runtime"), e.writeCacheFile(), e._checkCacheSizeLimit()
        }
        setTimeout(function() {
          console.warn("[cacheManager] backfill cache sizes start, ".concat(t.length, " files, async mode: ").concat(i)),
            function o() {
              var c = t.slice(n, n + 20);
              if (0 === c.length) {
                a();
                return
              }
              var r = c.length,
                s = setTimeout(function() {
                  for (; r > 0;) l()
                }, 3e3);

              function l() {
                0 == (r -= 1) && (clearTimeout(s), (n += c.length) < t.length ? setTimeout(o, 200) : a())
              }
              c.forEach(function(t) {
                var n = e.cachedFiles.get(t);
                if (!n) {
                  l();
                  return
                }
                i ? _(n.url, function(e) {
                  n.size = e || 0, l()
                }) : (n.size = p(n.url), l())
              })
            }()
        }, 2e3)
      },
      _deleteFileCB: function(e) {
        e || (this.outOfStorage = !1)
      },
      makeBundleFolder: function(e) {
        r(this.cacheDir + "/" + e, !0)
      },
      unzipAndCacheBundle: function(e, t, i, n) {
        var a = Date.now().toString(),
          o = "".concat(this.cacheDir, "/").concat(i, "/").concat(a).concat(b++),
          c = this;
        r(o, !0), f(t, o, function(t) {
          if (t) {
            d(o, !0), m(t) && (console.warn("[cacheManager] unzip out of storage: ".concat(e, ", message: ").concat(t.message)), c.outOfStorage = !0, c.autoClear && c.clearLRU(209715200)), n && n(t);
            return
          }
          c.cachedFiles.add(e, {
            bundle: i,
            url: o,
            lastTime: a
          }), c.writeCacheFile(), n && n(null, o)
        })
      },
      _isZipFile: function(e) {
        return ".zip" === e.slice(-4)
      }
    }
  }, {}],
  4: [function(e, t, i) {
    e("./Editbox"), e("./AssetManager")
  }, {
    "./AssetManager": 1,
    "./Editbox": 2
  }],
  5: [function(t, i, n) {
    function a(e) {
      return (a = "function" == typeof Symbol && "symbol" == typeof Symbol.iterator ? function(e) {
        return typeof e
      } : function(e) {
        return e && "function" == typeof Symbol && e.constructor === Symbol && e !== Symbol.prototype ? "symbol" : typeof e
      })(e)
    }

    function o(e, t) {
      return (o = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function(e, t) {
        return e.__proto__ = t, e
      })(e, t)
    }

    function c(e) {
      return (c = Object.setPrototypeOf ? Object.getPrototypeOf.bind() : function(e) {
        return e.__proto__ || Object.getPrototypeOf(e)
      })(e)
    }
    if (cc.internal.VideoPlayer) {
      var r = cc.internal.VideoPlayer.EventType,
        s = cc.Vec3,
        l = cc.mat4(),
        u = new s,
        h = new s,
        d = wx.getSystemInfoSync().pixelRatio;
      cc.internal.VideoPlayerImplManager.getImpl = function(e) {
        return new f(e)
      };
      var f = function(t) {
        ! function(e, t) {
          if ("function" != typeof t && null !== t) throw TypeError("Super expression must either be null or a function");
          e.prototype = Object.create(t && t.prototype, {
            constructor: {
              value: e,
              writable: !0,
              configurable: !0
            }
          }), Object.defineProperty(e, "prototype", {
            writable: !1
          }), t && o(e, t)
        }(m, t);
        var i, n, f = (i = function() {
          if ("undefined" == typeof Reflect || !Reflect.construct || Reflect.construct.sham) return !1;
          if ("function" == typeof Proxy) return !0;
          try {
            return Boolean.prototype.valueOf.call(Reflect.construct(Boolean, [], function() {})), !0
          } catch (e) {
            return !1
          }
        }(), function() {
          var e, t = c(m);
          return e = i ? Reflect.construct(t, arguments, c(this).constructor) : t.apply(this, arguments),
            function(e, t) {
              if (t && ("object" === a(t) || "function" == typeof t)) return t;
              if (void 0 !== t) throw TypeError("Derived constructors may only return object or undefined");
              return function(e) {
                if (void 0 === e) throw ReferenceError("this hasn't been initialised - super() hasn't been called");
                return e
              }(e)
            }(this, e)
        });

        function m(t) {
          return ! function(t, i) {
            if (!e._(t, i)) throw TypeError("Cannot call a class as a function")
          }(this, m), f.call(this, t)
        }
        return n = [{
            key: "syncClip",
            value: function(e) {
              this.removeVideoPlayer(), e && this.createVideoPlayer(e._nativeAsset)
            }
          }, {
            key: "syncURL",
            value: function(e) {
              this.removeVideoPlayer(), e && this.createVideoPlayer(e)
            }
          }, {
            key: "onCanplay",
            value: function() {
              this._loaded || (this._loaded = !0, this.setVisible(this._visible), this.dispatchEvent(r.READY_TO_PLAY), this.delayedPlay())
            }
          }, {
            key: "_bindEvent",
            value: function() {
              var e = this._video,
                t = this;
              e && (e.onPlay(function() {
                t._video === e && (t._playing = !0, t.dispatchEvent(r.PLAYING))
              }), e.onEnded(function() {
                t._video === e && (t._playing = !1, t._currentTime = t._duration, t.dispatchEvent(r.COMPLETED))
              }), e.onPause(function() {
                t._video === e && (t._playing = !1, t.dispatchEvent(r.PAUSED))
              }), e.onTimeUpdate(function(e) {
                t._duration = e.duration, t._currentTime = e.position
              }))
            }
          }, {
            key: "_unbindEvent",
            value: function() {
              var e = this._video;
              e && (e.offPlay(), e.offEnded(), e.offPause(), e.offTimeUpdate())
            }
          }, {
            key: "createVideoPlayer",
            value: function(e) {
              if (!__globalAdapter.createVideo) {
                console.warn("VideoPlayer not supported");
                return
              }
              this._video || (this._video = __globalAdapter.createVideo(), this._video.showCenterPlayBtn = !1, this._video.controls = !1, this._duration = 0, this._currentTime = 0, this._loaded = !1, this.setVisible(this._visible), this._bindEvent(), this._forceUpdate = !0), this.setURL(e), this._forceUpdate = !0
            }
          }, {
            key: "setURL",
            value: function(e) {
              var t = this._video;
              if (t && t.src !== e) {
                t.stop(), this._unbindEvent(), t.autoplay = !0, t.src = e, t.muted = !0;
                var i = this;
                this._loaded = !1, t.onPlay(function() {
                  t.offPlay(), i._bindEvent(), t.stop(), t.muted = !1, i._loaded = !0, i._playing = !1, i._currentTime = 0, i.dispatchEvent(r.READY_TO_PLAY), t.autoplay = !1
                })
              }
            }
          }, {
            key: "removeVideoPlayer",
            value: function() {
              var e = this.video;
              e && (e.stop(), e.destroy(), this._playing = !1, this._loaded = !1, this._loadedMeta = !1, this._ignorePause = !1, this._cachedCurrentTime = 0, this._video = null)
            }
          }, {
            key: "setVisible",
            value: function(e) {
              var t = this._video;
              t && this._visible !== e && (e ? t.width = this._actualWidth || 0 : t.width = 0, this._visible = e)
            }
          }, {
            key: "getDuration",
            value: function() {
              return this.duration()
            }
          }, {
            key: "duration",
            value: function() {
              return this._duration
            }
          }, {
            key: "syncPlaybackRate",
            value: function(e) {
              var t = this._video;
              t && e !== t.playbackRate && (.5 === e | .8 === e | 1 === e | 1.25 === e | 1.5 === e ? t.playbackRate = e : console.warn("The platform does not support this PlaybackRate!"))
            }
          }, {
            key: "syncVolume",
            value: function() {
              console.warn("The platform does not support")
            }
          }, {
            key: "syncMute",
            value: function(e) {
              var t = this._video;
              t && t.muted !== e && (t.muted = e)
            }
          }, {
            key: "syncLoop",
            value: function(e) {
              var t = this._video;
              t && t.loop !== e && (t.loop = e)
            }
          }, {
            key: "syncStayOnBottom",
            value: function() {
              console.warn("The platform does not support")
            }
          }, {
            key: "getCurrentTime",
            value: function() {
              return this.video ? this.currentTime() : -1
            }
          }, {
            key: "currentTime",
            value: function() {
              return this._currentTime
            }
          }, {
            key: "seekTo",
            value: function(e) {
              var t = this._video;
              t && this._loaded && t.seek(e)
            }
          }, {
            key: "disable",
            value: function(e) {
              this._video && (e || this._video.pause(), this.setVisible(!1), this._visible = !1)
            }
          }, {
            key: "enable",
            value: function() {
              this._video && (this.setVisible(!0), this._visible = !0)
            }
          }, {
            key: "canPlay",
            value: function() {
              this._video.play(), this.syncCurrentTime()
            }
          }, {
            key: "resume",
            value: function() {
              var e = this._video;
              !this._playing && e && e.play()
            }
          }, {
            key: "pause",
            value: function() {
              var e = this._video;
              this._playing && e && e.pause()
            }
          }, {
            key: "stop",
            value: function() {
              var e = this,
                t = this._video;
              t && this._visible && (this._playing || t.play(), t.stop().then(function(t) {
                if (t.errMsg && !t.errMsg.includes("ok")) {
                  console.error("failed to stop video player");
                  return
                }
                e._currentTime = 0, e._playing = !1, e.dispatchEvent(r.STOPPED)
              }))
            }
          }, {
            key: "canFullScreen",
            value: function(e) {
              this._video && this.setFullScreenEnabled(e)
            }
          }, {
            key: "setFullScreenEnabled",
            value: function(e) {
              var t = this._video;
              t && this._fullScreenEnabled !== e && (e ? t.requestFullScreen() : t.exitFullScreen(), this._fullScreenEnabled = e)
            }
          }, {
            key: "syncKeepAspectRatio",
            value: function(e) {
              console.warn("On wechat game videoPlayer is always keep the aspect ratio")
            }
          }, {
            key: "syncMatrix",
            value: function() {
              if (this._video && this._component && this._uiTrans) {
                var e = this.UICamera;
                if (e) {
                  this._component.node.getWorldMatrix(l);
                  var t = this._uiTrans.contentSize,
                    i = t.width,
                    n = t.height;
                  if (this._forceUpdate || this._m00 !== l.m00 || this._m01 !== l.m01 || this._m04 !== l.m04 || this._m05 !== l.m05 || this._m12 !== l.m12 || this._m13 !== l.m13 || this._w !== i || this._h !== n) {
                    this._m00 = l.m00, this._m01 = l.m01, this._m04 = l.m04, this._m05 = l.m05, this._m12 = l.m12, this._m13 = l.m13, this._w = i, this._h = n, cc.game.canvas.width;
                    var a = cc.game.canvas.height,
                      o = this._uiTrans.anchorPoint;
                    s.set(u, -o.x * this._w, (1 - o.y) * this._h, 0), s.set(h, (1 - o.x) * this._w, -o.y * this._h, 0), s.transformMat4(u, u, l), s.transformMat4(h, h, l), e.worldToScreen(u, u), e.worldToScreen(h, h);
                    var c = h.x - u.x,
                      r = u.y - h.y;
                    this._video.x = u.x / d, this._video.y = (a - u.y) / d, this._actualWidth = this._video.width = c / d, this._video.height = r / d, this._forceUpdate = !1
                  }
                }
              }
            }
          }],
          function(e, t) {
            for (var i = 0; i < t.length; i++) {
              var n = t[i];
              n.enumerable = n.enumerable || !1, n.configurable = !0, "value" in n && (n.writable = !0), Object.defineProperty(e, function(e) {
                var t = function(e, t) {
                  if ("object" !== a(e) || null === e) return e;
                  var i = e[Symbol.toPrimitive];
                  if (void 0 !== i) {
                    var n = i.call(e, t || "default");
                    if ("object" !== a(n)) return n;
                    throw TypeError("@@toPrimitive must return a primitive value.")
                  }
                  return ("string" === t ? String : Number)(e)
                }(e, "string");
                return "symbol" === a(t) ? t : String(t)
              }(n.key), n)
            }
          }(m.prototype, n), Object.defineProperty(m, "prototype", {
            writable: !1
          }), m
      }(cc.internal.VideoPlayerImpl)
    }
  }, {}],
  6: [function(e, t, i) {
    e("../../../../common/engine/index"), e("./VideoPlayer"), e("./sprite-frame")
  }, {
    "../../../../common/engine/index": 4,
    "./VideoPlayer": 5,
    "./sprite-frame": 7
  }],
  7: [function(t, i, n) {
    cc.SpriteFrame && (cc.SpriteFrame.prototype._checkPackable = function() {
      var t = cc.internal.dynamicAtlasManager;
      if (t) {
        var i = this._texture;
        if (!e._(i, cc.Texture2D) || i.isCompressed) {
          this._packable = !1;
          return
        }
        var n = this.width,
          a = this.height;
        if (!i.image || n > t.maxFrameSize || a > t.maxFrameSize) {
          this._packable = !1;
          return
        }
        i.image && i.image.getContext && (this._packable = !0)
      }
    })
  }, {}]
}, {}, [6]);