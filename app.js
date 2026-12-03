/* e-Hak - Application Form for JPJ e-Hakmilik. UI, local storage, PDF export, WhatsApp share */
(function () {
  "use strict";
  var STORE = "ehak.forms.v1";
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- defaults ---------- */
  var DEALER = {
    co: "PANGLIMA CITY MOTOR SDN. BHD.",
    addr: "Lot 7159, 8, Jln Klang Banting,\nTaman Perwira,\n42500 Telok Panglima Garang,\nSelangor.",
    fax: "03-3122 0582"
  };
  var DEFAULT_BANKS = ["BANK RAKYAT", "PUBLIC BANK", "PUBLIC ISLAMIC BANK", "MAYBANK", "MAYBANK ISLAMIC", "CIMB BANK", "CIMB ISLAMIC BANK",
    "RHB BANK", "RHB ISLAMIC BANK", "HONG LEONG BANK", "HONG LEONG ISLAMIC BANK", "AMBANK", "AMBANK ISLAMIC", "BANK ISLAM", "BANK MUAMALAT",
    "AFFIN BANK", "AFFIN ISLAMIC BANK", "ALLIANCE BANK", "ALLIANCE ISLAMIC BANK", "BSN", "UOB", "OCBC BANK", "OCBC AL-AMIN BANK", "HSBC",
    "HSBC AMANAH MALAYSIA", "STANDARD CHARTERED", "STANDARD CHARTERED SAADIQ", "AGROBANK", "MBSB BANK", "AL RAJHI BANKING & INVESTMENT CORPORATION (MALAYSIA)",
    "KUWAIT FINANCE HOUSE (MALAYSIA)", "TOYOTA CAPITAL MALAYSIA"];
  function getBanks() { return DEFAULT_BANKS.slice().sort(function (a, b) { return a.localeCompare(b, "en", { sensitivity: "base" }); }); }
  function getGroups() { return ((window.TOYOTA_MODELS || {}).groups || []).slice(); }
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function todayISO() {
    var t = new Date(), p = function (n) { return (n < 10 ? "0" : "") + n; };
    return t.getFullYear() + "-" + p(t.getMonth() + 1) + "-" + p(t.getDate());
  }
  /* "2025-01-21" -> "21-Jan-25" (long: "21-Jan-2025") ; day is not zero padded */
  function fmtDate(iso, long) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); if (!m) return "";
    return parseInt(m[3], 10) + "-" + MONTHS[parseInt(m[2], 10) - 1] + "-" + (long ? m[1] : m[1].slice(2));
  }

  var LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  /* "2026-12-03" -> "3 December 2026" */
  function fmtLongDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); if (!m) return "";
    return parseInt(m[3], 10) + " " + LONG_MONTHS[parseInt(m[2], 10) - 1] + " " + m[1];
  }

  /* ---------- storage ---------- */
  function load() { try { return JSON.parse(localStorage.getItem(STORE)) || []; } catch (e) { return []; } }
  function saveAll(list) {
    try { localStorage.setItem(STORE, JSON.stringify(list)); return true; }
    catch (e) { toast("Could not save - phone storage is full."); return false; }
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  var forms = load();
  var current = null;

  /* ---------- schema ----------
     Placeholders show example values only; hirer details always start empty. */
  var SECTIONS = [
    { title: "1. Letter", open: true, fields: [
      { key: "date", label: "Date of letter", type: "date" },
      { key: "bank", label: "To (Bank)", ph: "Type or tap ▾ to pick a bank", combo: "bank", caps: true },
      { key: "bankaddr", label: "Bank address (one line per row, max 5)", ph: "Level 3, Menara Contoh,\nJalan Sultan Ismail,\n50250 Kuala Lumpur.", textarea: true }] },
    { title: "2. Hirer & LOU", open: true, fields: [
      { key: "hirer", label: "Name of Hirer", ph: "Wan Jasni", caps: true, req: true },
      { key: "nirc", label: "NIRC / Passport / Company / BR No.", ph: "910806-07-5371", nirc: true, req: true },
      { key: "lou", label: "LOU Reference No.", ph: "BRM/72(137137)/V106/NW/25/2914080", caps: true, req: true },
      { key: "loud", label: "Date of LOU", type: "date", req: true }] },
    { title: "3. Vehicle", open: true, fields: [
      { key: "model", label: "Vehicle Make / Model", ph: "Type or tap ▾ to pick a model", combo: "model", req: true },
      { key: "year", label: "Year Make", ph: String(new Date().getFullYear()), mode: "numeric", max: 4, req: true },
      { key: "chassis", label: "Chassis No.", ph: "PM7LRNC1WSCP05102", caps: true, nospace: true, req: true },
      { key: "engine", label: "Engine No.", ph: "4A91KCR9902", caps: true, nospace: true, req: true },
      { key: "reg", label: "Registration No.", ph: "Leave empty until JPJ registers it", caps: true },
      { key: "claim", label: "Bank Ownership Claim No.", ph: "Leave empty if not yet received", caps: true }] },
    { title: "4. From (Dealer)", open: false, fields: [
      { key: "co", label: "Company", caps: true },
      { key: "addr", label: "Address (one line per row, max 6)", textarea: true },
      { key: "fax", label: "Fax", ph: "03-3122 0582" }] },
    { title: "5. Confirmed By", open: true, fields: [
      { key: "confirm", label: "Confirmed by (type your name, printed as a signature)", ph: "Type your name", sig: true }] }
  ];

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === "text") e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (k) { if (k) e.appendChild(k); });
    return e;
  }
  function comboEl(f) {
    var isModel = f.combo === "model";
    var input = el("input", { "data-k": f.key, type: "text", placeholder: f.ph || "", list: "dl_" + f.key, autocomplete: "off" });
    if (f.caps) { input.setAttribute("autocapitalize", "characters"); input.className = "caps"; }
    var sel = el("select", { class: "combo-pick", "aria-label": isModel ? "Pick a model" : "Pick a bank" });
    var dl = el("datalist", { id: "dl_" + f.key });
    function applyList() {
      sel.textContent = ""; dl.textContent = "";
      sel.appendChild(el("option", { value: "", text: isModel ? "Pick a Toyota model" : "Pick a bank" }));
      if (isModel) {
        getGroups().forEach(function (g) {
          sel.appendChild(el("optgroup", { label: g.model }, g.variants.map(function (v) { dl.appendChild(el("option", { value: v })); return el("option", { value: v, text: v }); })));
        });
      } else {
        getBanks().forEach(function (b) { sel.appendChild(el("option", { value: b, text: b })); dl.appendChild(el("option", { value: b })); });
      }
      syncCombos();
    }
    applyList();
    sel.addEventListener("change", function () {
      if (!sel.value) return;
      input.value = sel.value; input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    var combo = el("label", { class: "f" }, [el("span", { text: f.label }),
      el("div", { class: "combo" }, [input, el("span", { class: "combo-btn", "aria-hidden": "true", text: "▾" }), sel]), dl]);
    return combo;
  }
  function fieldEl(f) {
    if (f.combo) return comboEl(f);
    if (f.choices) {
      return el("label", { class: "f" }, [el("span", { text: f.label }),
        el("select", { "data-k": f.key }, f.choices.map(function (c) { return el("option", { value: c[0], text: c[1] }); }))]);
    }
    var input;
    if (f.textarea) input = el("textarea", { "data-k": f.key, rows: "5", placeholder: f.ph || "" });
    else {
      input = el("input", { "data-k": f.key, type: f.type || "text", placeholder: f.ph || "" });
      if (f.caps) { input.setAttribute("autocapitalize", "characters"); input.className = "caps"; }
      if (f.mode) input.setAttribute("inputmode", f.mode);
      if (f.max) input.setAttribute("maxlength", String(f.max));
      if (f.nirc) { input.setAttribute("autocapitalize", "characters"); input.setAttribute("data-nirc", "1"); }
      if (f.nospace) input.setAttribute("data-nospace", "1");
      if (f.sig) { input.className = "sig-input"; input.setAttribute("autocapitalize", "words"); input.setAttribute("autocomplete", "name"); input.setAttribute("maxlength", "40"); }
    }
    return el("label", { class: "f" }, [el("span", { text: f.label }), input]);
  }
  /* required fields get a red * after the label */
  function reqFieldEl(f) {
    var n = fieldEl(f);
    if (f.req) { var sp = n.querySelector("span"); if (sp) sp.appendChild(el("b", { class: "req", text: " *", "aria-hidden": "true" })); }
    return n;
  }
  function buildForm() {
    var form = $("form"); form.innerHTML = "";
    SECTIONS.forEach(function (s) {
      var d = el("details", { class: "sec" }, [el("summary", { text: s.title }), el("div", { class: "sec-body" }, s.fields.map(reqFieldEl))]);
      if (s.open) d.open = true;
      form.appendChild(d);
    });
    form.addEventListener("input", onInput);
  }
  function syncCombos() {
    document.querySelectorAll("#form .combo").forEach(function (c) {
      var i = c.querySelector("input"), s = c.querySelector("select"), v = (i.value || "").trim().toLowerCase();
      var hit = Array.prototype.find.call(s.options, function (o) { return o.value && o.value.toLowerCase() === v; });
      s.value = hit ? hit.value : "";
    });
  }
  function fillForm(data) {
    document.querySelectorAll("#form [data-k]").forEach(function (i) {
      var v = data[i.getAttribute("data-k")]; i.value = v === undefined || v === null ? "" : v;
      if (i.tagName === "SELECT" && !i.value) i.selectedIndex = 0;   /* old letters: default to the first choice */
    });
    syncCombos(); refreshBar();
  }
  /* NIRC: 12 digits are formatted 910806-07-5371; anything with letters (passport / company) is left alone */
  function fmtNirc(v) {
    var s = v.replace(/[\s-]/g, "");
    if (!/^\d{1,12}$/.test(s)) return v.toUpperCase();
    var out = s.slice(0, 6);
    if (s.length > 6) out += "-" + s.slice(6, 8);
    if (s.length > 8) out += "-" + s.slice(8);
    return out;
  }
  function onInput(e) {
    var t = e.target, k = t.getAttribute && t.getAttribute("data-k");
    if (!k || !current) return;
    var p = t.selectionStart, nv = t.value;
    if (t.getAttribute("data-nirc")) nv = fmtNirc(t.value);
    else if (t.className === "caps") nv = t.value.toUpperCase();
    if (t.getAttribute("data-nospace")) nv = nv.replace(/[^A-Za-z0-9-]/g, "");
    if (k === "year") nv = nv.replace(/\D/g, "").slice(0, 4);
    if (nv !== t.value) { t.value = nv; try { if (t.type === "text") t.setSelectionRange(nv.length, nv.length); } catch (x) { /* ignore */ } }
    current.data[k] = t.value; refreshBar(); scheduleSave(); syncCombos();
    var lb = t.closest && t.closest("label.f"); if (lb && lb.classList.contains("missing") && t.value.trim()) lb.classList.remove("missing");
  }
  /* PDF / WhatsApp only when every required field is filled; otherwise mark the empty ones and jump to the first */
  function checkRequired() {
    var empty = [];
    SECTIONS.forEach(function (s) {
      s.fields.forEach(function (f) {
        if (!f.req) return;
        var i = document.querySelector('#form [data-k="' + f.key + '"]'), lb = i && i.closest("label.f");
        var miss = !((current.data[f.key] || "").toString().trim());
        if (lb) lb.classList.toggle("missing", miss);
        if (miss) empty.push({ f: f, i: i, lb: lb });
      });
    });
    if (!empty.length) return true;
    var first = empty[0], det = first.lb && first.lb.closest("details"); if (det) det.open = true;
    if (first.lb) first.lb.scrollIntoView({ block: "center", behavior: "smooth" });
    if (first.i) { try { first.i.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    toast("Please fill in: " + empty.map(function (x) { return x.f.label.replace(/ \(.*$/, ""); }).join(", "));
    return false;
  }
  function refreshBar() {
    if (!current) return;
    $("dueVal").textContent = (current.data.hirer || "").trim() || "(no hirer yet)";
  }
  var saveTimer = null;
  function scheduleSave() { clearTimeout(saveTimer); saveTimer = setTimeout(saveCurrent, 300); }
  function saveCurrent() {
    if (!current) return;
    current.updated = Date.now();
    var i = forms.findIndex(function (o) { return o.id === current.id; });
    if (i < 0) forms.unshift(current); else forms[i] = current;
    saveAll(forms);
  }

  /* ---------- views ---------- */
  function showList() {
    saveCurrent(); current = null;
    $("listView").hidden = false; $("editView").hidden = true; $("editBar").hidden = true;
    $("backBtn").hidden = true; renderList(); window.scrollTo(0, 0);
  }
  function renderList() {
    forms.sort(function (a, b) { return b.updated - a.updated; });
    var box = $("orderList"); box.innerHTML = ""; $("emptyMsg").hidden = forms.length > 0;
    forms.forEach(function (o) {
      var d = o.data;
      var info = el("div", { class: "info" }, [
        el("div", { class: "name", text: d.hirer || "(no hirer yet)" }),
        el("div", { class: "meta", text: [d.model, d.chassis].filter(Boolean).join(" | ") || "Draft" }),
        el("div", { class: "amt" + (d.reg ? " ok" : ""), text: (d.bank || "-") + " | " + (fmtDate(d.date) || "-") })]);
      var dup = el("button", { class: "small", text: "Copy" });
      var del = el("button", { class: "small danger", text: "Delete" });
      var card = el("div", { class: "order" }, [info, el("div", { class: "acts" }, [dup, del])]);
      info.addEventListener("click", function () { openForm(o.id); });
      dup.addEventListener("click", function () {
        var cp = { id: uid(), updated: Date.now(), data: JSON.parse(JSON.stringify(o.data)) };
        forms.unshift(cp); saveAll(forms); renderList(); toast("Copied");
      });
      del.addEventListener("click", function () {
        if (!confirm("Delete the letter for " + (d.hirer || "this hirer") + "? This cannot be undone.")) return;
        forms = forms.filter(function (x) { return x.id !== o.id; }); saveAll(forms); renderList();
      });
      box.appendChild(card);
    });
  }
  function openForm(id) {
    var o = forms.find(function (x) { return x.id === id; }); if (!o) return;
    current = o;
    $("listView").hidden = true; $("editView").hidden = false; $("editBar").hidden = false;
    $("backBtn").hidden = false;
    fillForm(o.data); window.scrollTo(0, 0); location.hash = "#edit";
  }
  function newForm() {
    var last = forms[0] && forms[0].data;
    var o = { id: uid(), updated: Date.now(), data: {
      date: todayISO(), bank: (last && last.bank) || "BANK RAKYAT", year: String(new Date().getFullYear()),
      confirm: (last && last.confirm) || "",
      co: (last && last.co) || DEALER.co, addr: (last && last.addr) || DEALER.addr, fax: (last && last.fax) || DEALER.fax } };
    forms.unshift(o); saveAll(forms); openForm(o.id);
  }

  /* ---------- PDF (A4 portrait, laid out like the original letter) ---------- */
  function buildPdf(d) {
    var doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4" });
    var F = "helvetica";
    if (window.INTER_PDF) {
      [["Regular", "normal"], ["Bold", "bold"], ["Italic", "italic"]].forEach(function (s) {
        doc.addFileToVFS("Inter-" + s[0] + ".ttf", window.INTER_PDF[s[0]]); doc.addFont("Inter-" + s[0] + ".ttf", "Inter", s[1]);
      });
      F = "Inter";
    }
    var SIG = false;
    if (window.SIGNATURE_PDF) {
      try { doc.addFileToVFS("MoonDance.ttf", window.SIGNATURE_PDF); doc.addFont("MoonDance.ttf", "Signature", "normal"); SIG = true; } catch (e) { SIG = false; }
    }
    var u = 210 / 1240;                               /* 1u = 1px of the original 1240px wide letter */
    var BODY = 9, INK = 20;
    doc.setTextColor(INK);
    function txt(s, x, y, o) {                        /* x,y in u; y is the vertical centre of the line */
      o = o || {};
      var size = o.size || BODY, maxW = o.maxW ? o.maxW * u : 0;
      doc.setFont(F, o.bold ? "bold" : "normal"); doc.setFontSize(size);
      while (maxW && size > 5 && doc.getTextWidth(s) > maxW) { size -= 0.25; doc.setFontSize(size); }
      doc.text(s, x * u, y * u, { baseline: "middle", align: o.align || "left" });
      return doc.getTextWidth(s);
    }
    var L = 107, VX = 294, LH = 26.7;

    txt("Date", L, 118); txt(":", 243, 118); txt(fmtLongDate(d.date), VX, 118);
    txt("To", L, 172); txt(":", 243, 172); txt(String(d.bank || ""), VX + 3, 172, { bold: true, maxW: 700 });
    String(d.bankaddr || "").split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 5)
      .forEach(function (s, i) { txt(s, VX + 3, 172 + LH * (i + 1), { maxW: 700 }); });
    txt("From", L, 334); txt(":", 243, 334);
    txt(String(d.co || ""), VX, 334, { bold: true, maxW: 760 });
    var lines = String(d.addr || "").split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 6);
    if (String(d.fax || "").trim()) lines = lines.slice(0, 5).concat(["Fax : " + String(d.fax).trim()]);
    lines.forEach(function (s, i) { txt(s, VX, 334 + LH * (i + 1), { maxW: 760 }); });

    txt("Dear Sir,", L, 524);
    var tw = txt("APPLICATION FORM FOR JPJ e-HAKMILIK", L, 577, { bold: true });
    doc.setDrawColor(INK); doc.setLineWidth(0.25); doc.line(L * u, 577 * u + 2.1, L * u + tw, 577 * u + 2.1);
    ["Kindly be informed that the following vehicle is ready for registration at", "JPJ and you may proceed to lodge your ownership claim through",
      "e-Hakmilik system.", "Details are as follow:-"].forEach(function (s, i) { txt(s, L, 631 + LH * i); });

    /* table */
    var X0 = 103, XM = 562, X1 = 1102, ys = [752, 806, 847, 900, 955, 1027, 1081, 1136, 1190, 1244];
    var labels = ["LOU Reference No.", "Date of LOU", "Name of Hirer", "NIRC/Passport/Company/BR No.", "Vehicle Make/Model", "Chassis No.", "Engine No.", "Registration No.", "Bank Ownership Claim No."];
    var vals = [d.lou, fmtLongDate(d.loud), d.hirer, d.nirc, null, d.chassis, d.engine, d.reg, d.claim];
    var cx = (XM + X1) / 2, cw = X1 - XM - 30;
    doc.setFillColor(230, 230, 230); doc.rect(565 * u, 955 * u, (1100 - 565) * u, (998 - 955) * u, "F");
    doc.setDrawColor(17); doc.setLineWidth(2 * u);
    doc.rect(X0 * u, ys[0] * u, (X1 - X0) * u, (ys[9] - ys[0]) * u, "S");
    for (var i = 1; i < 9; i++) doc.line(X0 * u, ys[i] * u, X1 * u, ys[i] * u);
    doc.line(XM * u, ys[0] * u, XM * u, ys[9] * u);
    labels.forEach(function (lb, i) {
      var mid = (ys[i] + ys[i + 1]) / 2;
      txt(lb, 107, mid);
      if (i === 4) {
        txt(String(d.model || ""), cx, 976, { align: "center", bold: true, size: 9.5, maxW: cw });
        txt("YEAR MAKE " + String(d.year || "").trim(), cx, 1012, { align: "center", bold: true, size: 9.5, maxW: cw });
      } else {
        /* every filled-in value in the table is bold, like Chassis / Engine */
        txt(String(vals[i] || ""), cx, mid, { align: "center", bold: true, size: 9.5, maxW: cw });
      }
    });

    txt("Thank you.", L, 1283);
    var cname = String(d.confirm || "").replace(/\s+/g, " ").trim();
    if (!cname) txt("Confirmed by : -", L, 1337);
    else {
      var lw = txt("Confirmed by :", L, 1337);
      var sx = L * u + lw + 3;                                  /* mm, just after the label */
      if (SIG) {
        var ssz = BODY * 1.73, smax = 1100 * u - sx;           /* about 15.5 pt (Moon Dance has a low x-height); only shrinks if the name is too long */
        doc.setFont("Signature", "normal"); doc.setFontSize(ssz);
        while (ssz > 5 && doc.getTextWidth(cname) > smax) { ssz -= 0.25; doc.setFontSize(ssz); }
        doc.text(cname, sx, 1337 * u, { baseline: "middle" });
      } else {
        txt(cname, (sx / u), 1337, { italic: true, bold: true, maxW: 700 });
      }
    }
    txt(String(d.co || ""), L, 1444, { bold: true, maxW: 900 });
    txt("Dealer's stamp & Signature", L, 1472);
    return doc;
  }
  function fileName(d) {
    var s = (d.hirer || d.chassis || "form").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
    return "e-Hakmilik_" + s + ".pdf";
  }
  function makeFile() {
    saveCurrent();
    var blob = buildPdf(current.data).output("blob"), name = fileName(current.data);
    var file = null; try { file = new File([blob], name, { type: "application/pdf" }); } catch (e) { /* old browser */ }
    return { blob: blob, name: name, file: file };
  }
  function summary(d) {
    return ["*APPLICATION FORM FOR JPJ e-HAKMILIK*", "Hirer: " + (d.hirer || "-"), "NIRC: " + (d.nirc || "-"), "Vehicle: " + (d.model || "-") + " (" + (d.year || "-") + ")",
      "Chassis: " + (d.chassis || "-"), "Engine: " + (d.engine || "-"), "", d.co || ""].join("\n");
  }
  function openSheet() {
    if (!checkRequired()) return;
    var r; try { r = makeFile(); } catch (e) { toast("Could not create PDF: " + e.message); return; }
    var url = URL.createObjectURL(r.blob), body = $("sheetBody"); body.innerHTML = "";
    body.appendChild(el("div", { class: "fname", text: r.name + "  (" + Math.round(r.blob.size / 1024) + " KB, A4 1 page)" }));
    body.appendChild(el("a", { class: "primary act", href: url, download: r.name, text: "1. Download PDF" }));
    var sh = el("button", { class: "primary act", type: "button", text: "2. Share (WhatsApp, Email, Drive)" });
    sh.addEventListener("click", function () { shareFile(r, sh); });
    body.appendChild(sh);
    body.appendChild(el("a", { class: "primary act sec2", href: url, target: "_blank", rel: "noopener", text: "3. Open / Print" }));
    $("sheet").hidden = false; $("sheet").dataset.url = url;
  }
  function closeSheet() {
    $("sheet").hidden = true; var u = $("sheet").dataset.url;
    if (u) setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  /* Share: phones open the system share sheet with the PDF (WhatsApp, Email, Drive...); desktop downloads it and opens WhatsApp */
  function shareFile(r, btn) {
    if (r.file && navigator.canShare && navigator.canShare({ files: [r.file] })) {
      btn.disabled = true;
      navigator.share({ files: [r.file], title: r.name, text: summary(current.data) })
        .catch(function (e) { if (e && e.name !== "AbortError") toast("Share failed: " + e.message); })
        .then(function () { btn.disabled = false; });
      return;
    }
    var url = URL.createObjectURL(r.blob), a = el("a", { href: url, download: r.name });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    window.open("https://wa.me/?text=" + encodeURIComponent(summary(current.data)), "_blank", "noopener");
    toast("PDF downloaded. In WhatsApp, attach " + r.name);
  }
  var toastTimer;
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 3200); }

  /* ---------- wire up ---------- */
  buildForm();
  $("newBtn").addEventListener("click", newForm);
  $("backBtn").addEventListener("click", function () { if (location.hash === "#edit") history.back(); else showList(); });
  $("pdfBtn").addEventListener("click", openSheet);
  $("sheetClose").addEventListener("click", closeSheet);
  $("sheet").addEventListener("click", function (e) { if (e.target.id === "sheet") closeSheet(); });
  window.addEventListener("hashchange", function () { if (location.hash !== "#edit" && current) showList(); });
  window.addEventListener("pagehide", saveCurrent);
  document.addEventListener("visibilitychange", function () { if (document.hidden) saveCurrent(); });
  if (location.hash === "#edit") history.replaceState(null, "", location.pathname);
  showList();
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register("sw.js").catch(function () {});
  window.__eh = { buildPdf: buildPdf, forms: function () { return forms; } };
})();
