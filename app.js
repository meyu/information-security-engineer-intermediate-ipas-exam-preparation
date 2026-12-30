'use strict';
/* iPAS 資安中級每日備考（GitHub Pages 靜態版）
   課程資料：data/lessons.json；進度：localStorage（progress.js）。
   無帳號、無追蹤、進度不上傳。 */
(function () {
  var P = window.IpasProgress;
  var app = document.getElementById('app');
  var data = null;
  var state = P.load(window.localStorage);
  var filter = 'all';
  var scrollHandler = null;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------- 簡易 Markdown 呈現（先跳脫 HTML 再套格式） ---------- */
  function inlineMd(s) {
    var out = esc(s);
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return out;
  }

  function renderMarkdown(md) {
    var lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    var html = [];
    var i = 0;
    function isTableRow(l) { return /^\s*\|.*\|\s*$/.test(l); }
    function splitRow(l) {
      return l.trim().replace(/^\||\|$/g, '').split('|').map(function (c) { return c.trim(); });
    }
    while (i < lines.length) {
      var line = lines[i];
      if (!line.trim()) { i++; continue; }
      var h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        var level = h[1].length;
        html.push('<h' + level + '>' + inlineMd(h[2]) + '</h' + level + '>');
        i++; continue;
      }
      if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { html.push('<hr>'); i++; continue; }
      if (/^```/.test(line)) {
        var code = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        html.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>');
        continue;
      }
      if (isTableRow(line) && i + 1 < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1])) {
        var head = splitRow(line);
        i += 2;
        var rows = [];
        while (i < lines.length && isTableRow(lines[i])) { rows.push(splitRow(lines[i])); i++; }
        var t = '<table><thead><tr>' + head.map(function (c) {
          return '<th>' + inlineMd(c) + '</th>';
        }).join('') + '</tr></thead><tbody>';
        rows.forEach(function (r) {
          t += '<tr>' + r.map(function (c) { return '<td>' + inlineMd(c) + '</td>'; }).join('') + '</tr>';
        });
        html.push(t + '</tbody></table>');
        continue;
      }
      if (/^\s*>\s?/.test(line)) {
        var quote = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          quote.push(lines[i].replace(/^\s*>\s?/, '')); i++;
        }
        html.push('<blockquote>' + renderMarkdown(quote.join('\n')) + '</blockquote>');
        continue;
      }
      if (/^\s*[-*]\s+/.test(line)) {
        var items = [];
        while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
          items.push(lines[i].replace(/^\s*[-*]\s+/, '')); i++;
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) &&
                 !/^\s*[-*]\s+/.test(lines[i])) {
            items[items.length - 1] += ' ' + lines[i].trim(); i++;
          }
        }
        html.push('<ul>' + items.map(function (it) {
          return '<li>' + inlineMd(it) + '</li>';
        }).join('') + '</ul>');
        continue;
      }
      if (/^\s*\d+[.)]\s+/.test(line)) {
        var oitems = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
          oitems.push(lines[i].replace(/^\s*\d+[.)]\s+/, '')); i++;
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) &&
                 !/^\s*\d+[.)]\s+/.test(lines[i])) {
            oitems[oitems.length - 1] += ' ' + lines[i].trim(); i++;
          }
        }
        html.push('<ol>' + oitems.map(function (it) {
          return '<li>' + inlineMd(it) + '</li>';
        }).join('') + '</ol>');
        continue;
      }
      var para = [line.trim()];
      i++;
      while (i < lines.length && lines[i].trim() &&
             !/^(#{1,4})\s+/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i]) &&
             !/^\s*\d+[.)]\s+/.test(lines[i]) && !/^\s*>/.test(lines[i]) &&
             !isTableRow(lines[i])) {
        para.push(lines[i].trim()); i++;
      }
      html.push('<p>' + inlineMd(para.join(' ')) + '</p>');
    }
    return html.join('\n');
  }

  /* ---------- 共用 ---------- */
  function save() { P.save(window.localStorage, state); }
  function lessonProgress(id) {
    if (!state.lessons[id]) state.lessons[id] = P.blankLesson();
    return state.lessons[id];
  }
  function subjectName(s) { return s === 'planning' ? '資訊安全規劃實務' : '資訊安全防護實務'; }
  function slotName(s) { return s === 'am' ? '早場' : '晚場'; }
  function scoreOf(lesson) {
    var prog = state.lessons[lesson.id];
    if (!prog) return null;
    var answered = 0, correct = 0;
    lesson.questions.forEach(function (q, idx) {
      var a = prog.answers['q' + (idx + 1)];
      if (a && a.sel) {
        answered++;
        if (P.sanitizeSel(a.sel) === P.sanitizeSel(q.answer)) correct++;
      }
    });
    return { answered: answered, correct: correct, total: lesson.questions.length };
  }
  function cleanupScroll() {
    if (scrollHandler) {
      window.removeEventListener('scroll', scrollHandler);
      scrollHandler = null;
    }
  }

  /* ---------- 首頁 ---------- */
  function renderHome() {
    cleanupScroll();
    var examDate = (data && data.examDate) || '2027-04-24';
    var days = Math.ceil((new Date(examDate + 'T00:00:00+08:00') - new Date()) / 86400000);
    var readCount = 0, answeredQ = 0, correctQ = 0;
    data.lessons.forEach(function (lesson) {
      var prog = state.lessons[lesson.id];
      if (prog && prog.read === 2) readCount++;
      var s = scoreOf(lesson);
      if (s) { answeredQ += s.answered; correctQ += s.correct; }
    });
    var rate = answeredQ ? Math.round(correctQ / answeredQ * 100) + '%' : '—';
    var lessons = data.lessons.slice().sort(function (a, b) {
      return (b.date + b.slot).localeCompare(a.date + a.slot);
    }).filter(function (l) { return filter === 'all' || l.subject === filter; });

    var html = '<section class="hero"><h1>每日備考課程</h1>' +
      '<p class="countdown">距離 ' + esc(examDate) + ' 考試還有 <strong>' +
      (days >= 0 ? days : 0) + '</strong> 天</p>' +
      '<div class="stats">' +
      '<div class="stat"><span class="num">' + readCount + '/' + data.lessons.length +
      '</span><span class="label">已讀課程</span></div>' +
      '<div class="stat"><span class="num">' + answeredQ +
      '</span><span class="label">已作答題數</span></div>' +
      '<div class="stat"><span class="num">' + rate +
      '</span><span class="label">答對率</span></div>' +
      '</div></section>';

    html += '<div class="filters" role="group" aria-label="科目篩選">' +
      [['all', '全部'], ['planning', '規劃實務（早場）'], ['defense', '防護實務（晚場）']]
        .map(function (f) {
          return '<button class="chip" data-filter="' + f[0] + '" aria-pressed="' +
            (filter === f[0]) + '">' + f[1] + '</button>';
        }).join('') + '</div>';

    html += '<ul class="lesson-list">' + lessons.map(function (lesson) {
      var prog = state.lessons[lesson.id];
      var s = scoreOf(lesson);
      var badges = '';
      if (prog && prog.read === 2) badges += '<span class="badge read">已讀</span>';
      else if (prog && prog.read === 1) badges += '<span class="badge reading">閱讀中</span>';
      else badges += '<span class="badge">未讀</span>';
      if (s && s.answered === s.total) {
        badges += '<span class="badge done">已作答 ' + s.correct + '/' + s.total + '</span>';
      } else if (s && s.answered > 0) {
        badges += '<span class="badge reading">作答中 ' + s.answered + '/' + s.total + '</span>';
      } else {
        badges += '<span class="badge">未作答</span>';
      }
      return '<li class="lesson-card">' +
        '<a class="title" href="#/lesson/' + encodeURIComponent(lesson.id) + '">' +
        esc(lesson.code) + '　' + esc(lesson.topic) + '</a>' +
        '<div class="meta">' + esc(lesson.date) + ' ' + slotName(lesson.slot) + '・' +
        subjectName(lesson.subject) + '</div>' +
        '<div class="badges">' + badges + '</div></li>';
    }).join('') + '</ul>';

    app.innerHTML = html;
    app.querySelectorAll('[data-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        filter = btn.getAttribute('data-filter');
        renderHome();
      });
    });
    window.scrollTo(0, 0);
  }

  /* ---------- 課程頁 ---------- */
  function renderLesson(id) {
    cleanupScroll();
    var lesson = data.lessons.filter(function (l) { return l.id === id; })[0];
    if (!lesson) {
      app.innerHTML = '<p>找不到這堂課。<a href="#/">回課程列表</a></p>';
      return;
    }
    var prog = lessonProgress(id);
    var submitted = !!prog.submittedAt;
    var draft = {};
    lesson.questions.forEach(function (q, idx) {
      var a = prog.answers['q' + (idx + 1)];
      draft[idx] = a ? a.sel : '';
    });

    var html = '<div class="lesson-toolbar">' +
      '<a class="back-btn" href="#/">← 課程列表</a>' +
      '<span class="where">' + esc(lesson.date) + ' ' + slotName(lesson.slot) + '・' +
      esc(lesson.code) + ' ' + esc(lesson.topic) + '</span></div>';

    html += '<article class="lecture" id="lecture">' +
      renderMarkdown(lesson.lectureMd) + '</article>';

    html += '<div class="read-actions">' +
      '<button class="primary" id="mark-read">' +
      (prog.read === 2 ? '已標記讀完（點按取消）' : '標記為已讀完') + '</button>' +
      (prog.lastPos > 0.02 && prog.read !== 2
        ? '<button class="secondary" id="resume">繼續上次閱讀位置</button>' : '') +
      '<a class="secondary" href="#quiz" style="display:inline-block;border:1px solid var(--accent);border-radius:9px;padding:10px 18px;font-weight:600;">前往自測 ↓</a>' +
      '</div>';

    html += '<section class="quiz" id="quiz"><h2>自測（' +
      lesson.questions.length + ' 題）</h2>' +
      '<p class="muted">建議限時 15 分鐘作答，送出後才會顯示答案與解析。複選題請逐選項檢查。</p>' +
      '<div id="result"></div><form id="quiz-form">';

    lesson.questions.forEach(function (q, idx) {
      var multi = P.sanitizeSel(q.answer).length > 1;
      html += '<fieldset class="question" data-q="' + idx + '" style="border:1px solid var(--border);">' +
        '<div class="q-head"><span class="q-kind">' +
        (q.kind === 'past' ? '考古題' : '模擬題') + ' ' +
        ((idx % 5) + 1) + (multi ? '・複選' : '') + '</span>' +
        (q.source ? '<span class="q-source">' + esc(q.source) + '</span>' : '') +
        '</div><div class="q-stem">' + esc(q.stem) + '</div><div class="options">';
      q.options.forEach(function (opt, oi) {
        var key = 'ABCD'[oi];
        html += '<label class="option" data-key="' + key + '">' +
          '<input type="' + (multi ? 'checkbox' : 'radio') + '" name="q' + idx +
          '" value="' + key + '">' +
          '<span class="key">' + key + '.</span><span>' + esc(opt) + '</span></label>';
      });
      html += '</div>';
      if (q.figureText) {
        html += '<div class="figure"><div class="figure-title">附圖內容</div>' +
          esc(q.figureText) + '</div>';
      }
      html += '<div class="explanation" hidden></div></fieldset>';
    });

    html += '<div class="row"><button type="submit" class="primary" id="submit-btn">' +
      (submitted ? '重新送出作答' : '送出作答看答案') + '</button></div></form></section>';

    app.innerHTML = html;
    window.scrollTo(0, 0);

    /* 還原已選答案 */
    lesson.questions.forEach(function (q, idx) {
      applySelection(idx, draft[idx]);
    });
    if (submitted) showResults(lesson, draft);

    function applySelection(idx, sel) {
      var fs = app.querySelector('fieldset[data-q="' + idx + '"]');
      fs.querySelectorAll('input').forEach(function (input) {
        input.checked = sel.indexOf(input.value) >= 0;
        input.closest('.option').classList.toggle('selected', input.checked);
      });
    }

    function collectDraft() {
      var out = {};
      lesson.questions.forEach(function (q, idx) {
        var sel = '';
        app.querySelectorAll('input[name="q' + idx + '"]:checked')
          .forEach(function (input) { sel += input.value; });
        out[idx] = P.sanitizeSel(sel);
      });
      return out;
    }

    app.querySelector('#quiz-form').addEventListener('change', function (e) {
      var label = e.target.closest('.option');
      if (label) {
        var fs = label.closest('fieldset');
        fs.querySelectorAll('.option').forEach(function (o) {
          o.classList.toggle('selected', o.querySelector('input').checked);
        });
      }
    });

    app.querySelector('#quiz-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var current = collectDraft();
      var unanswered = lesson.questions.filter(function (q, idx) {
        return !current[idx];
      }).length;
      if (unanswered > 0 &&
          !window.confirm('還有 ' + unanswered + ' 題未作答，確定要送出嗎？')) return;
      var t = P.nowSec();
      lesson.questions.forEach(function (q, idx) {
        var qid = 'q' + (idx + 1);
        if (current[idx]) {
          var prev = prog.answers[qid];
          prog.answers[qid] = {
            sel: current[idx],
            at: (prev && prev.sel === current[idx]) ? prev.at : t
          };
        } else {
          delete prog.answers[qid];
        }
      });
      prog.submittedAt = t;
      prog.updatedAt = t;
      if (prog.read === 0) prog.read = 1;
      save();
      showResults(lesson, current);
      var resultEl = document.getElementById('result');
      if (resultEl.scrollIntoView) resultEl.scrollIntoView({ behavior: 'smooth' });
    });

    function showResults(lesson, selections) {
      var correct = 0;
      lesson.questions.forEach(function (q, idx) {
        var sel = P.sanitizeSel(selections[idx] || '');
        var ans = P.sanitizeSel(q.answer);
        var ok = sel === ans;
        if (ok) correct++;
        var fs = app.querySelector('fieldset[data-q="' + idx + '"]');
        fs.querySelectorAll('.option').forEach(function (o) {
          var key = o.getAttribute('data-key');
          o.classList.remove('correct', 'wrong');
          if (ans.indexOf(key) >= 0) o.classList.add('correct');
          else if (sel.indexOf(key) >= 0) o.classList.add('wrong');
        });
        var ex = fs.querySelector('.explanation');
        ex.hidden = false;
        ex.innerHTML = '<strong>' + (ok ? '答對' : '答錯') + '。正確答案：' +
          esc(ans) + '</strong>' +
          (q.explanation ? '\n' + esc(q.explanation) : '');
      });
      document.getElementById('result').innerHTML =
        '<div class="result-banner">本課得分 <strong>' + correct + ' / ' +
        lesson.questions.length + '</strong>　紀錄已保存在這台裝置。</div>';
    }

    app.querySelector('#mark-read').addEventListener('click', function () {
      prog.read = prog.read === 2 ? 1 : 2;
      prog.updatedAt = P.nowSec();
      save();
      renderLesson(id);
    });
    var resume = app.querySelector('#resume');
    if (resume) {
      resume.addEventListener('click', function () {
        var h = document.documentElement.scrollHeight - window.innerHeight;
        window.scrollTo(0, Math.max(0, h * prog.lastPos));
      });
    }

    /* 閱讀位置保存（節流） */
    var ticking = false;
    scrollHandler = function () {
      if (ticking) return;
      ticking = true;
      window.setTimeout(function () {
        ticking = false;
        var h = document.documentElement.scrollHeight - window.innerHeight;
        if (h <= 0) return;
        var pos = Math.min(1, Math.max(0, window.scrollY / h));
        if (Math.abs(pos - prog.lastPos) > 0.01) {
          prog.lastPos = pos;
          if (prog.read === 0 && pos > 0.02) prog.read = 1;
          prog.updatedAt = P.nowSec();
          save();
        }
      }, 400);
    };
    window.addEventListener('scroll', scrollHandler, { passive: true });
  }

  /* ---------- 進度搬運頁 ---------- */
  function renderProgress() {
    cleanupScroll();
    app.innerHTML =
      '<h1 style="font-size:1.3rem;">進度搬運（跨裝置）</h1>' +
      '<p class="muted">不用帳號：把進度碼或 QR Code 帶到另一台裝置匯入即可。' +
      '匯入時逐課、逐題依更新時間合併，不會整包覆蓋另一台的紀錄。' +
      '進度碼只在本機產生，不會送到任何伺服器。</p>' +

      '<section class="panel"><h2>匯出進度</h2>' +
      '<div class="row"><button class="primary" id="export-btn">產生進度碼與 QR Code</button>' +
      '<button class="secondary" id="export-json">下載 JSON 備份檔</button></div>' +
      '<div id="export-out"></div></section>' +

      '<section class="panel"><h2>匯入進度</h2>' +
      '<label for="import-code">貼上進度碼</label>' +
      '<textarea class="code-box" id="import-code" placeholder="IPAS1-..."></textarea>' +
      '<div class="row"><button class="primary" id="import-btn">檢查並準備合併</button></div>' +
      '<p class="muted">或選擇之前下載的 JSON 備份檔：</p>' +
      '<input type="file" id="import-file" accept="application/json,.json">' +
      '<div id="import-out"></div></section>' +

      '<section class="panel"><h2>清除本機進度</h2>' +
      '<p class="muted">只清除這台裝置瀏覽器裡的進度，不影響其他裝置。清除前建議先匯出備份。</p>' +
      '<button class="secondary" id="clear-btn">清除這台裝置的進度</button></section>';

    window.scrollTo(0, 0);
    var pendingImport = null;

    document.getElementById('export-btn').addEventListener('click', async function () {
      var out = document.getElementById('export-out');
      try {
        var code = await P.encodeProgressCode(state);
        var qrHtml = '';
        try {
          var qr = window.qrcode(0, 'L');
          qr.addData(code);
          qr.make();
          qrHtml = '<div class="qr-wrap">' + qr.createSvgTag(5, 16) + '</div>' +
            '<p class="muted" style="text-align:center;">用另一台裝置的相機掃描，或複製下方文字碼。</p>';
        } catch (e) {
          qrHtml = '<div class="notice info">進度資料較多，QR Code 放不下；' +
            '請複製下方文字碼，或改用 JSON 備份檔搬運。</div>';
        }
        out.innerHTML = qrHtml +
          '<label for="export-code">進度碼（共 ' + code.length + ' 字元）</label>' +
          '<textarea class="code-box" id="export-code" readonly></textarea>' +
          '<div class="row"><button class="secondary" id="copy-btn">複製進度碼</button></div>';
        document.getElementById('export-code').value = code;
        document.getElementById('copy-btn').addEventListener('click', function () {
          var box = document.getElementById('export-code');
          box.select();
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(code);
          } else {
            document.execCommand('copy');
          }
          this.textContent = '已複製';
        });
      } catch (e) {
        out.innerHTML = '<div class="notice error">產生進度碼失敗：' + esc(e.message) + '</div>';
      }
    });

    document.getElementById('export-json').addEventListener('click', function () {
      var payload = {
        app: 'ipas-exam-prep', kind: 'progress-backup',
        exportedAt: new Date().toISOString(),
        payload: P.stateToPayload(state)
      };
      var blob = new Blob([JSON.stringify(payload, null, 2)],
        { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'ipas-progress.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });

    function prepareImport(incoming) {
      pendingImport = incoming;
      var s = P.summarizeMerge(state, incoming);
      document.getElementById('import-out').innerHTML =
        '<div class="notice info">檢查通過。將合併 <strong>' + s.lessons +
        '</strong> 課、<strong>' + s.answers + '</strong> 題作答紀錄；其中 ' +
        s.newerAnswers + ' 題比這台裝置的紀錄新' +
        (s.conflicts ? '，' + s.conflicts + ' 題兩邊選擇不同（取較新的一邊）' : '') +
        '。這台裝置較新的紀錄會保留。</div>' +
        '<div class="row"><button class="primary" id="confirm-import">確認合併</button></div>';
      document.getElementById('confirm-import').addEventListener('click', function () {
        state = P.mergeStates(state, pendingImport);
        save();
        pendingImport = null;
        document.getElementById('import-out').innerHTML =
          '<div class="notice ok">合併完成。<a href="#/">回課程列表查看</a></div>';
      });
    }

    document.getElementById('import-btn').addEventListener('click', async function () {
      var out = document.getElementById('import-out');
      try {
        var incoming = await P.decodeProgressCode(
          document.getElementById('import-code').value);
        prepareImport(incoming);
      } catch (e) {
        out.innerHTML = '<div class="notice error">' + esc(e.message) + '</div>';
      }
    });

    document.getElementById('import-file').addEventListener('change', function () {
      var file = this.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var obj = JSON.parse(String(reader.result));
          var incoming = obj.payload ? P.payloadToState(obj.payload)
            : P.migrate(obj);
          prepareImport(incoming);
        } catch (e) {
          document.getElementById('import-out').innerHTML =
            '<div class="notice error">檔案無法解析，未寫入任何資料：' +
            esc(e.message) + '</div>';
        }
      };
      reader.readAsText(file);
    });

    document.getElementById('clear-btn').addEventListener('click', function () {
      if (!window.confirm('確定要清除這台裝置的全部進度嗎？此動作無法復原。')) return;
      window.localStorage.removeItem(P.STORAGE_KEY);
      state = P.emptyState();
      window.alert('已清除。');
      renderProgress();
    });
  }

  /* ---------- 路由與啟動 ---------- */
  function route() {
    var hash = window.location.hash || '#/';
    var m = hash.match(/^#\/lesson\/(.+)$/);
    if (m) { renderLesson(decodeURIComponent(m[1])); return; }
    if (hash === '#/progress') { renderProgress(); return; }
    renderHome();
  }

  fetch('data/lessons.json', { cache: 'no-cache' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (json) {
      data = json;
      window.addEventListener('hashchange', route);
      route();
    })
    .catch(function (e) {
      app.innerHTML = '<div class="notice error">課程資料載入失敗（' +
        esc(e.message) + '）。請確認網路連線後重新整理。</div>';
    });
})();
