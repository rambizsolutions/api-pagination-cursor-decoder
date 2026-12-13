(function () {
  "use strict";
  var Logic = window.PaginationCursorLogic;

  var input = document.getElementById("input");
  var decodeBtn = document.getElementById("decode");
  var clearBtn = document.getElementById("clear");
  var detected = document.getElementById("detected");
  var errorEl = document.getElementById("error");
  var resultPanel = document.getElementById("result-panel");
  var fieldsBody = document.querySelector("#fields tbody");
  var strategyEl = document.getElementById("strategy");
  var rawEl = document.getElementById("raw");
  var editPanel = document.getElementById("edit-panel");
  var editEl = document.getElementById("edit");
  var encodeBtn = document.getElementById("encode");
  var copyBtn = document.getElementById("copy");
  var encodeError = document.getElementById("encode-error");
  var outputEl = document.getElementById("output");

  var currentAlphabet = "std";

  function clearError() {
    errorEl.textContent = "";
    encodeError.textContent = "";
  }

  function renderFields(fields) {
    fieldsBody.innerHTML = "";
    fields.forEach(function (f) {
      var tr = document.createElement("tr");
      var k = document.createElement("td");
      k.textContent = f.key;
      var v = document.createElement("td");
      v.textContent = f.value === null ? "null" : String(f.value);
      var m = document.createElement("td");
      m.textContent = f.meaning || "";
      tr.appendChild(k);
      tr.appendChild(v);
      tr.appendChild(m);
      fieldsBody.appendChild(tr);
    });
  }

  function doDecode() {
    clearError();
    var res = Logic.decode(input.value);
    if (!res.ok) {
      errorEl.textContent = res.error;
      detected.textContent = "";
      detected.className = "badge";
      resultPanel.hidden = true;
      editPanel.hidden = true;
      return;
    }
    detected.textContent = "detected: " + res.kind;
    detected.className = "badge on";
    renderFields(res.fields);
    strategyEl.textContent = res.strategy;
    rawEl.textContent = res.raw;
    resultPanel.hidden = false;
    editPanel.hidden = false;
    editEl.value = res.raw;
    outputEl.value = "";
    currentAlphabet = res.alphabet === "url" ? "url" : "std";
  }

  function doEncode() {
    encodeError.textContent = "";
    var parsed;
    try {
      parsed = JSON.parse(editEl.value);
    } catch (e) {
      encodeError.textContent = "Edited payload is not valid JSON: " + e.message;
      outputEl.value = "";
      return;
    }
    outputEl.value = Logic.encode(parsed, currentAlphabet);
  }

  function doCopy() {
    if (!outputEl.value) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(outputEl.value).catch(function () {});
    } else {
      outputEl.select();
      try { document.execCommand("copy"); } catch (e) {}
    }
  }

  function doClear() {
    input.value = "";
    editEl.value = "";
    outputEl.value = "";
    detected.textContent = "";
    detected.className = "badge";
    clearError();
    resultPanel.hidden = true;
    editPanel.hidden = true;
  }

  decodeBtn.addEventListener("click", doDecode);
  encodeBtn.addEventListener("click", doEncode);
  copyBtn.addEventListener("click", doCopy);
  clearBtn.addEventListener("click", doClear);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) doDecode();
  });
})();
