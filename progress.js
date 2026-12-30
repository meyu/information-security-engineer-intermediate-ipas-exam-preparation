/* iPAS 備考進度：本機保存、進度碼編解碼與合併邏輯。
   純邏輯模組，瀏覽器與 Node 測試共用。不做任何網路請求。 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'ipas-exam-prep.progress.v1';
  var SCHEMA = 1;
  var CODE_PREFIX = 'IPAS1-';

  function nowSec() { return Math.floor(Date.now() / 1000); }

  function emptyState() {
    return { schema: SCHEMA, updatedAt: 0, lessons: {} };
  }

  /* 舊格式遷移：schema 0 為 {lessons:{id:{read:true,answers:{q1:"B"}}}}，
     或直接是 lessons map。遷移不清空任何紀錄。 */
  function migrate(raw) {
    if (!raw || typeof raw !== 'object') return emptyState();
    if (raw.schema === SCHEMA && raw.lessons && typeof raw.lessons === 'object') {
      return normalizeState(raw);
    }
    var src = (raw.lessons && typeof raw.lessons === 'object') ? raw.lessons : raw;
    var state = emptyState();
    Object.keys(src).forEach(function (id) {
      var l = src[id] || {};
      var lesson = blankLesson();
      lesson.read = l.read ? 2 : (l.reading ? 1 : 0);
      lesson.lastPos = clamp01(l.lastPos || 0);
      lesson.updatedAt = l.updatedAt || 0;
      lesson.submittedAt = l.submittedAt || 0;
      var answers = l.answers || {};
      Object.keys(answers).forEach(function (qid) {
        var a = answers[qid];
        if (typeof a === 'string') {
          lesson.answers[qid] = { sel: sanitizeSel(a), at: l.updatedAt || 0 };
        } else if (a && typeof a === 'object') {
          lesson.answers[qid] = { sel: sanitizeSel(a.sel || ''), at: a.at || 0 };
        }
      });
      state.lessons[id] = lesson;
    });
    state.updatedAt = raw.updatedAt || 0;
    return state;
  }

  function blankLesson() {
    return { read: 0, lastPos: 0, updatedAt: 0, submittedAt: 0, answers: {} };
  }

  function clamp01(n) {
    n = Number(n) || 0;
    return n < 0 ? 0 : (n > 1 ? 1 : n);
  }

  function sanitizeSel(sel) {
    var out = '';
    String(sel || '').toUpperCase().split('').forEach(function (c) {
      if ('ABCD'.indexOf(c) >= 0 && out.indexOf(c) < 0) out += c;
    });
    return out.split('').sort().join('');
  }

  function normalizeState(state) {
    var out = emptyState();
    out.updatedAt = state.updatedAt || 0;
    Object.keys(state.lessons || {}).forEach(function (id) {
      var l = state.lessons[id] || {};
      var lesson = blankLesson();
      lesson.read = [0, 1, 2].indexOf(l.read) >= 0 ? l.read : 0;
      lesson.lastPos = clamp01(l.lastPos);
      lesson.updatedAt = l.updatedAt || 0;
      lesson.submittedAt = l.submittedAt || 0;
      Object.keys(l.answers || {}).forEach(function (qid) {
        var a = l.answers[qid] || {};
        var sel = sanitizeSel(a.sel);
        if (sel) lesson.answers[qid] = { sel: sel, at: a.at || 0 };
      });
      out.lessons[id] = lesson;
    });
    return out;
  }

  function load(storage) {
    try {
      var raw = storage.getItem(STORAGE_KEY);
      if (!raw) return emptyState();
      return migrate(JSON.parse(raw));
    } catch (e) {
      return emptyState();
    }
  }

  function save(storage, state) {
    state.schema = SCHEMA;
    state.updatedAt = nowSec();
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return state;
  }

  /* ---- 緊湊編碼：state -> tuple payload ---- */
  function selToMask(sel) {
    var m = 0;
    sanitizeSel(sel).split('').forEach(function (c) { m |= (1 << 'ABCD'.indexOf(c)); });
    return m;
  }
  function maskToSel(m) {
    var out = '';
    for (var i = 0; i < 4; i++) if (m & (1 << i)) out += 'ABCD'[i];
    return out;
  }

  function stateToPayload(state) {
    var lessons = [];
    Object.keys(state.lessons).sort().forEach(function (id) {
      var l = state.lessons[id];
      var answers = [];
      Object.keys(l.answers).sort().forEach(function (qid) {
        var a = l.answers[qid];
        var idx = parseInt(String(qid).replace(/^q/, ''), 10);
        if (!idx || idx < 1) return;
        answers.push([idx, selToMask(a.sel), a.at || 0]);
      });
      if (!l.read && !answers.length && !l.lastPos) return;
      lessons.push([id, l.read || 0, Math.round(clamp01(l.lastPos) * 100),
        l.updatedAt || 0, l.submittedAt || 0, answers]);
    });
    return { v: SCHEMA, t: nowSec(), L: lessons };
  }

  function payloadToState(payload) {
    if (!payload || payload.v !== SCHEMA || !Array.isArray(payload.L)) {
      throw new Error('進度資料格式不正確');
    }
    var state = emptyState();
    payload.L.forEach(function (row) {
      if (!Array.isArray(row) || typeof row[0] !== 'string') return;
      var lesson = blankLesson();
      lesson.read = [0, 1, 2].indexOf(row[1]) >= 0 ? row[1] : 0;
      lesson.lastPos = clamp01((row[2] || 0) / 100);
      lesson.updatedAt = row[3] || 0;
      lesson.submittedAt = row[4] || 0;
      (row[5] || []).forEach(function (a) {
        if (!Array.isArray(a)) return;
        var sel = maskToSel(a[1] || 0);
        if (sel && a[0] >= 1) lesson.answers['q' + a[0]] = { sel: sel, at: a[2] || 0 };
      });
      state.lessons[row[0]] = lesson;
    });
    state.updatedAt = payload.t || 0;
    return state;
  }

  /* ---- CRC32 校驗 ---- */
  var crcTable = null;
  function crc32(str) {
    if (!crcTable) {
      crcTable = [];
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        crcTable[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    var bytes = new TextEncoder().encode(str);
    for (var i = 0; i < bytes.length; i++) {
      crc = crcTable[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return ((crc ^ 0xFFFFFFFF) >>> 0).toString(16).padStart(8, '0');
  }

  function bytesToBase64Url(bytes) {
    var bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function base64UrlToBytes(s) {
    s = s.replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = atob(s);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function gzipBytes(bytes) {
    var stream = new Blob([bytes]).stream()
      .pipeThrough(new CompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function gunzipBytes(bytes) {
    var stream = new Blob([bytes]).stream()
      .pipeThrough(new DecompressionStream('gzip'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  /* ---- 二進位緊湊編碼（讓完整進度塞得進 QR Code） ----
     課程 id 為 YYYY-MM-DD-am/pm 時：日期以距 2026-01-01 的天數差編碼，
     時間以分鐘為單位、逐課差分編碼，作答選擇以 4-bit mask 打包。
     非標準 id 退回 JSON 編碼。 */
  var EPOCH_DAY = Date.UTC(2026, 0, 1) / 86400000;
  var EPOCH_MIN = Date.UTC(2026, 0, 1) / 60000;

  function writeVarint(out, n) {
    n = n >>> 0;
    do {
      var b = n & 0x7F;
      n >>>= 7;
      out.push(n ? (b | 0x80) : b);
    } while (n);
  }
  function writeZigzag(out, n) {
    writeVarint(out, n >= 0 ? n * 2 : -n * 2 - 1);
  }
  function Reader(bytes) { this.bytes = bytes; this.pos = 0; }
  Reader.prototype.byte = function () {
    if (this.pos >= this.bytes.length) throw new Error('進度碼內容不完整');
    return this.bytes[this.pos++];
  };
  Reader.prototype.varint = function () {
    var result = 0, shift = 0, b;
    do {
      b = this.byte();
      result += (b & 0x7F) * Math.pow(2, shift);
      shift += 7;
      if (shift > 35) throw new Error('進度碼內容不正確');
    } while (b & 0x80);
    return result;
  };
  Reader.prototype.zigzag = function () {
    var n = this.varint();
    return (n % 2 === 0) ? n / 2 : -(n + 1) / 2;
  };

  function stateToBinary(state) {
    var ids = Object.keys(state.lessons).sort();
    var rows = [];
    for (var i = 0; i < ids.length; i++) {
      var m = ids[i].match(/^(\d{4})-(\d{2})-(\d{2})-(am|pm)$/);
      if (!m) return null;
      var l = state.lessons[ids[i]];
      if (!l.read && !Object.keys(l.answers).length && !l.lastPos) continue;
      rows.push({
        day: Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 - EPOCH_DAY,
        slot: m[4] === 'pm' ? 1 : 0,
        lesson: l
      });
    }
    var out = [1, 0]; /* 版本、保留 */
    writeVarint(out, rows.length);
    var prevDay = 0, prevUpdatedMin = 0;
    rows.forEach(function (row) {
      var l = row.lesson;
      writeVarint(out, row.day - prevDay);
      prevDay = row.day;
      out.push(row.slot | ((l.read || 0) << 1) | (l.submittedAt ? 8 : 0));
      out.push(Math.round(clamp01(l.lastPos) * 100));
      var updatedMin = l.updatedAt ? Math.floor(l.updatedAt / 60) - EPOCH_MIN : 0;
      writeZigzag(out, updatedMin - prevUpdatedMin);
      prevUpdatedMin = updatedMin;
      var baseMin = updatedMin;
      if (l.submittedAt) {
        var submittedMin = Math.floor(l.submittedAt / 60) - EPOCH_MIN;
        writeZigzag(out, submittedMin - updatedMin);
        baseMin = submittedMin;
      }
      var qids = Object.keys(l.answers);
      var maxQ = 0;
      qids.forEach(function (qid) {
        var idx = parseInt(String(qid).replace(/^q/, ''), 10);
        if (idx > maxQ) maxQ = idx;
      });
      out.push(maxQ);
      for (var q = 1; q <= maxQ; q += 2) {
        var lo = l.answers['q' + q] ? selToMask(l.answers['q' + q].sel) : 0;
        var hi = (q + 1 <= maxQ && l.answers['q' + (q + 1)])
          ? selToMask(l.answers['q' + (q + 1)].sel) : 0;
        out.push(lo | (hi << 4));
      }
      for (var q2 = 1; q2 <= maxQ; q2++) {
        var a = l.answers['q' + q2];
        if (a && a.sel) {
          var atMin = a.at ? Math.floor(a.at / 60) - EPOCH_MIN : baseMin;
          writeZigzag(out, atMin - baseMin);
        }
      }
    });
    return new Uint8Array(out);
  }

  function binaryToState(bytes) {
    var r = new Reader(bytes);
    var version = r.byte();
    r.byte();
    if (version !== 1) throw new Error('進度碼版本不支援');
    var count = r.varint();
    var state = emptyState();
    var prevDay = 0, prevUpdatedMin = 0;
    for (var i = 0; i < count; i++) {
      var day = prevDay + r.varint();
      prevDay = day;
      var flags = r.byte();
      var slot = flags & 1 ? 'pm' : 'am';
      var date = new Date((EPOCH_DAY + day) * 86400000);
      var id = date.toISOString().slice(0, 10) + '-' + slot;
      var lesson = blankLesson();
      lesson.read = (flags >> 1) & 3;
      lesson.lastPos = clamp01(r.byte() / 100);
      var updatedMin = prevUpdatedMin + r.zigzag();
      prevUpdatedMin = updatedMin;
      lesson.updatedAt = updatedMin ? (updatedMin + EPOCH_MIN) * 60 : 0;
      var baseMin = updatedMin;
      if (flags & 8) {
        var submittedMin = updatedMin + r.zigzag();
        lesson.submittedAt = (submittedMin + EPOCH_MIN) * 60;
        baseMin = submittedMin;
      }
      var maxQ = r.byte();
      var masks = [];
      for (var q = 1; q <= maxQ; q += 2) {
        var packed = r.byte();
        masks[q] = packed & 15;
        if (q + 1 <= maxQ) masks[q + 1] = (packed >> 4) & 15;
      }
      for (var q2 = 1; q2 <= maxQ; q2++) {
        if (masks[q2]) {
          var atMin = baseMin + r.zigzag();
          lesson.answers['q' + q2] = {
            sel: maskToSel(masks[q2]),
            at: (atMin + EPOCH_MIN) * 60
          };
        }
      }
      state.lessons[id] = lesson;
    }
    return state;
  }

  /* 進度碼格式：IPAS1-<flag><base64url>.<crc32>
     b = 二進位+gzip，B = 二進位未壓縮，c = JSON+gzip，u = JSON 未壓縮
     （CompressionStream 不可用時用未壓縮 fallback） */
  async function encodeProgressCode(state) {
    var binary = stateToBinary(state);
    var flag, body;
    if (binary) {
      flag = 'B'; body = binary;
      if (typeof CompressionStream !== 'undefined') {
        try { body = await gzipBytes(binary); flag = 'b'; }
        catch (e) { flag = 'B'; body = binary; }
      }
    } else {
      var bytes = new TextEncoder().encode(JSON.stringify(stateToPayload(state)));
      flag = 'u'; body = bytes;
      if (typeof CompressionStream !== 'undefined') {
        try { body = await gzipBytes(bytes); flag = 'c'; }
        catch (e) { flag = 'u'; body = bytes; }
      }
    }
    var payload = flag + bytesToBase64Url(body);
    return CODE_PREFIX + payload + '.' + crc32(payload);
  }

  async function decodeProgressCode(code) {
    var text = String(code || '').trim().replace(/\s+/g, '');
    if (text.indexOf(CODE_PREFIX) !== 0) {
      throw new Error('進度碼格式不正確：應以 IPAS1- 開頭');
    }
    var rest = text.slice(CODE_PREFIX.length);
    var dot = rest.lastIndexOf('.');
    if (dot < 1) throw new Error('進度碼缺少校驗碼');
    var payload = rest.slice(0, dot);
    var check = rest.slice(dot + 1).toLowerCase();
    if (crc32(payload) !== check) {
      throw new Error('進度碼校驗失敗：內容可能不完整或抄寫錯誤，未寫入任何資料');
    }
    var flag = payload[0];
    var bytes;
    try {
      bytes = base64UrlToBytes(payload.slice(1));
    } catch (e) {
      throw new Error('進度碼解碼失敗，未寫入任何資料');
    }
    if (flag === 'b' || flag === 'B') {
      var binBytes = bytes;
      if (flag === 'b') {
        if (typeof DecompressionStream === 'undefined') {
          throw new Error('此瀏覽器不支援解壓縮進度碼，請改用 JSON 檔案匯入');
        }
        binBytes = await gunzipBytes(bytes);
      }
      return binaryToState(binBytes);
    }
    var jsonBytes;
    if (flag === 'c') {
      if (typeof DecompressionStream === 'undefined') {
        throw new Error('此瀏覽器不支援解壓縮進度碼，請改用 JSON 檔案匯入');
      }
      jsonBytes = await gunzipBytes(bytes);
    } else if (flag === 'u') {
      jsonBytes = bytes;
    } else {
      throw new Error('進度碼版本不支援');
    }
    var payloadObj;
    try {
      payloadObj = JSON.parse(new TextDecoder().decode(jsonBytes));
    } catch (e) {
      throw new Error('進度碼內容無法解析，未寫入任何資料');
    }
    return payloadToState(payloadObj);
  }

  /* ---- 合併：逐課閱讀狀態、逐題作答，依更新時間取較新者 ---- */
  function summarizeMerge(current, incoming) {
    var summary = { lessons: 0, answers: 0, newerLessons: 0, newerAnswers: 0, conflicts: 0 };
    Object.keys(incoming.lessons).forEach(function (id) {
      var inc = incoming.lessons[id];
      var cur = current.lessons[id];
      summary.lessons++;
      summary.answers += Object.keys(inc.answers).length;
      if (!cur) {
        summary.newerLessons++;
        summary.newerAnswers += Object.keys(inc.answers).length;
        return;
      }
      if ((inc.updatedAt || 0) > (cur.updatedAt || 0)) summary.newerLessons++;
      Object.keys(inc.answers).forEach(function (qid) {
        var a = inc.answers[qid];
        var b = cur.answers[qid];
        if (!b) { summary.newerAnswers++; return; }
        if (a.sel !== b.sel) summary.conflicts++;
        if ((a.at || 0) > (b.at || 0)) summary.newerAnswers++;
      });
    });
    return summary;
  }

  function mergeStates(current, incoming) {
    var out = normalizeState(JSON.parse(JSON.stringify(current)));
    Object.keys(incoming.lessons).forEach(function (id) {
      var inc = incoming.lessons[id];
      var cur = out.lessons[id];
      if (!cur) {
        out.lessons[id] = JSON.parse(JSON.stringify(inc));
        return;
      }
      if ((inc.updatedAt || 0) >= (cur.updatedAt || 0)) {
        cur.read = Math.max(cur.read, inc.read);
        cur.lastPos = inc.lastPos;
        cur.updatedAt = inc.updatedAt;
      }
      if ((inc.submittedAt || 0) > (cur.submittedAt || 0)) {
        cur.submittedAt = inc.submittedAt;
      }
      Object.keys(inc.answers).forEach(function (qid) {
        var a = inc.answers[qid];
        var b = cur.answers[qid];
        if (!b || (a.at || 0) >= (b.at || 0)) {
          cur.answers[qid] = { sel: a.sel, at: a.at || 0 };
        }
      });
    });
    out.updatedAt = nowSec();
    return out;
  }

  var api = {
    STORAGE_KEY: STORAGE_KEY,
    SCHEMA: SCHEMA,
    CODE_PREFIX: CODE_PREFIX,
    nowSec: nowSec,
    emptyState: emptyState,
    blankLesson: blankLesson,
    migrate: migrate,
    normalizeState: normalizeState,
    sanitizeSel: sanitizeSel,
    load: load,
    save: save,
    stateToPayload: stateToPayload,
    payloadToState: payloadToState,
    crc32: crc32,
    encodeProgressCode: encodeProgressCode,
    decodeProgressCode: decodeProgressCode,
    summarizeMerge: summarizeMerge,
    mergeStates: mergeStates
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.IpasProgress = api;
})(typeof window !== 'undefined' ? window : globalThis);
