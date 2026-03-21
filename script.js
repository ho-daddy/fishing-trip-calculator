// ============================================
// 출조 정산 계산기 - 메인 스크립트 (v2)
// ============================================

// 고정 멤버 명단
const MEMBERS = ['진일', '윤환', '백윤', '정호', '진규', '윤수', '현철', '주연', '재범', '민', '숙견'];

// 앱 상태
let state = {
  tripName: '',
  participants: [],
  expenses: []
};

// ============================================
// 초기화
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  loadFromStorage();
  renderAll();

  document.getElementById('tripName').addEventListener('input', (e) => {
    state.tripName = e.target.value;
    saveToStorage();
  });
});

// ============================================
// 참가자 관리
// ============================================

function renderMemberSelect() {
  const select = document.getElementById('participantSelect');
  const available = MEMBERS.filter(m => !state.participants.includes(m));

  select.innerHTML = '<option value="">-- 멤버 선택 --</option>' +
    available.map(name => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join('');

  select.disabled = available.length === 0;
}

function addParticipant() {
  const select = document.getElementById('participantSelect');
  const name = select.value;

  if (!name) return;

  state.participants.push(name);

  // 기존 지출항목 중 전원분담인 항목에 새 참가자 자동 추가
  state.expenses.forEach(exp => {
    if (exp.splitAll) {
      exp.participants = [...state.participants];
    }
  });

  saveToStorage();
  renderMemberSelect();
  renderParticipants();
  renderExpenses();
  autoCalculate();
}

function removeParticipant(name) {
  if (!confirm(`"${name}" 참가자를 삭제하시겠습니까?`)) return;

  state.participants = state.participants.filter(p => p !== name);

  // 지출항목에서 참가자/결제자 정리
  state.expenses.forEach(exp => {
    exp.participants = exp.participants.filter(p => p !== name);
    if (exp.payer === name) {
      exp.payer = state.participants[0] || '';
    }
  });

  saveToStorage();
  renderMemberSelect();
  renderAll();
}

// ============================================
// 지출항목 관리
// ============================================

function addExpense() {
  state.expenses.push({
    id: Date.now(),
    name: '',
    amount: 0,
    payer: state.participants[0] || '',
    splitAll: true,
    participants: [...state.participants]
  });

  saveToStorage();
  renderExpenses();
}

function removeExpense(id) {
  state.expenses = state.expenses.filter(e => e.id !== id);
  saveToStorage();
  renderExpenses();
  autoCalculate();
}

function updateExpenseName(id, value) {
  const expense = state.expenses.find(e => e.id === id);
  if (expense) expense.name = value;
  saveToStorage();
}

function updateExpenseAmount(id, value) {
  const expense = state.expenses.find(e => e.id === id);
  if (expense) expense.amount = Number(value) || 0;
  saveToStorage();
  renderExpensePerPerson(id);
  autoCalculate();
}

function updateExpensePayer(id, value) {
  const expense = state.expenses.find(e => e.id === id);
  if (expense) expense.payer = value;
  saveToStorage();
  autoCalculate();
}

function setSplitMode(id, mode) {
  const expense = state.expenses.find(e => e.id === id);
  if (!expense) return;

  if (mode === 'all') {
    expense.splitAll = true;
    expense.participants = [...state.participants];
  } else {
    expense.splitAll = false;
  }

  saveToStorage();
  renderExpenses();
  autoCalculate();
}

function toggleExpenseParticipant(id, name) {
  const expense = state.expenses.find(e => e.id === id);
  if (!expense) return;

  if (expense.participants.includes(name)) {
    expense.participants = expense.participants.filter(p => p !== name);
  } else {
    expense.participants.push(name);
  }

  saveToStorage();
  renderExpensePerPerson(id);
  autoCalculate();
}

// ============================================
// 템플릿
// ============================================

function loadTemplate() {
  if (state.participants.length === 0) {
    alert('참가자를 먼저 등록해주세요.');
    return;
  }

  if (state.expenses.length > 0) {
    if (!confirm('기존 지출항목을 모두 삭제하고 템플릿을 불러오시겠습니까?')) {
      return;
    }
  }

  state.expenses = [];

  const templates = [
    { name: '선비', splitAll: true },
    { name: '숙박', splitAll: true },
    { name: '미끼', splitAll: false },
    { name: '식사 (저녁)', splitAll: true },
    { name: '식사 (아침)', splitAll: true }
  ];

  templates.forEach(t => {
    state.expenses.push({
      id: Date.now() + Math.random(),
      name: t.name,
      amount: 0,
      payer: state.participants[0],
      splitAll: t.splitAll,
      participants: t.splitAll ? [...state.participants] : []
    });
  });

  saveToStorage();
  renderExpenses();
  autoCalculate();
}

// ============================================
// 실지출 자동 집계
// ============================================

function calculateActualPayments() {
  const payments = {};
  state.participants.forEach(p => payments[p] = 0);

  state.expenses.forEach(exp => {
    if (exp.payer && payments.hasOwnProperty(exp.payer)) {
      payments[exp.payer] += exp.amount;
    }
  });

  return payments;
}

// ============================================
// 정산 계산 (자동)
// ============================================

function autoCalculate() {
  const area = document.getElementById('resultArea');

  if (state.participants.length === 0 || state.expenses.length === 0) {
    area.innerHTML = '<p style="color:#a0aec0;font-size:0.9rem;text-align:center;">참가자와 지출항목을 입력하면 자동으로 정산됩니다.</p>';
    return;
  }

  // 유효한 지출이 있는지 확인
  const hasValidExpense = state.expenses.some(e => e.amount > 0);
  if (!hasValidExpense) {
    area.innerHTML = '<p style="color:#a0aec0;font-size:0.9rem;text-align:center;">금액을 입력하면 자동으로 정산됩니다.</p>';
    return;
  }

  calculate();
}

function calculate() {
  const actualPayments = calculateActualPayments();

  // 참가자별 항목별 분담금 계산
  const breakdown = {};
  state.participants.forEach(p => {
    breakdown[p] = {};
  });

  state.expenses.forEach(exp => {
    const perPerson = exp.participants.length > 0
      ? Math.round(exp.amount / exp.participants.length)
      : 0;

    state.participants.forEach(p => {
      breakdown[p][exp.id] = exp.participants.includes(p) ? perPerson : 0;
    });
  });

  // 참가자별 총 분담금, 실지출, 정산금액
  const results = state.participants.map(name => {
    const shares = breakdown[name];
    const totalShare = Object.values(shares).reduce((sum, v) => sum + v, 0);
    const actualPaid = actualPayments[name] || 0;
    const settlement = totalShare - actualPaid;

    return { name, shares, totalShare, actualPaid, settlement };
  });

  renderResult(results);
}

// ============================================
// 렌더링
// ============================================

function renderAll() {
  document.getElementById('tripName').value = state.tripName;
  renderMemberSelect();
  renderParticipants();
  renderExpenses();
  autoCalculate();
}

function renderParticipants() {
  const list = document.getElementById('participantList');
  list.innerHTML = state.participants.map(name => `
    <li>
      ${escapeHtml(name)}
      <button onclick="removeParticipant('${escapeJs(name)}')" title="삭제">&times;</button>
    </li>
  `).join('');
}

function renderExpenses() {
  const container = document.getElementById('expenseList');
  container.innerHTML = state.expenses.map((exp, idx) => {
    const perPerson = exp.participants.length > 0 && exp.amount > 0
      ? Math.round(exp.amount / exp.participants.length)
      : 0;

    return `
    <div class="expense-card">
      <div class="expense-header">
        <strong>항목 ${idx + 1}</strong>
        <button class="btn btn-remove" onclick="removeExpense(${exp.id})">삭제</button>
      </div>
      <div class="expense-fields">
        <div class="field">
          <label>항목명</label>
          <input type="text" value="${escapeHtml(exp.name)}"
            onchange="updateExpenseName(${exp.id}, this.value)"
            placeholder="예: 선비, 미끼, 식사">
        </div>
        <div class="field">
          <label>총 비용 (원)</label>
          <input type="number" value="${exp.amount || ''}"
            oninput="updateExpenseAmount(${exp.id}, this.value)"
            placeholder="0" min="0" inputmode="numeric">
        </div>
      </div>
      <div class="expense-payer">
        <label>실제 결제자</label>
        <select onchange="updateExpensePayer(${exp.id}, this.value)">
          ${state.participants.length === 0
            ? '<option value="">참가자를 먼저 등록해주세요</option>'
            : state.participants.map(name =>
              `<option value="${escapeHtml(name)}" ${exp.payer === name ? 'selected' : ''}>${escapeHtml(name)}</option>`
            ).join('')}
        </select>
      </div>
      <div class="split-mode">
        <label>분담자 선택</label>
        <div class="split-toggle">
          <label class="radio-label">
            <input type="radio" name="split-${exp.id}" value="all"
              ${exp.splitAll ? 'checked' : ''}
              onchange="setSplitMode(${exp.id}, 'all')">
            전원 분담
          </label>
          <label class="radio-label">
            <input type="radio" name="split-${exp.id}" value="select"
              ${!exp.splitAll ? 'checked' : ''}
              onchange="setSplitMode(${exp.id}, 'select')">
            선택...
          </label>
        </div>
      </div>
      ${!exp.splitAll ? `
      <div class="checkbox-group">
        ${state.participants.map(name => `
          <label>
            <input type="checkbox"
              ${exp.participants.includes(name) ? 'checked' : ''}
              onchange="toggleExpenseParticipant(${exp.id}, '${escapeJs(name)}')">
            ${escapeHtml(name)}
          </label>
        `).join('')}
      </div>` : ''}
      ${state.participants.length === 0
        ? '<p class="hint">참가자를 먼저 등록해주세요.</p>'
        : ''}
      <p class="per-person-calc" id="perPerson-${exp.id}">
        ${perPerson > 0
          ? `1인당 ${formatNumber(perPerson)}원 (${exp.participants.length}명 분담)`
          : ''}
      </p>
    </div>`;
  }).join('');
}

function renderExpensePerPerson(id) {
  const expense = state.expenses.find(e => e.id === id);
  if (!expense) return;

  const el = document.getElementById(`perPerson-${id}`);
  if (!el) return;

  const perPerson = expense.participants.length > 0 && expense.amount > 0
    ? Math.round(expense.amount / expense.participants.length)
    : 0;

  el.textContent = perPerson > 0
    ? `1인당 ${formatNumber(perPerson)}원 (${expense.participants.length}명 분담)`
    : '';
}

function renderResult(results) {
  const area = document.getElementById('resultArea');
  const expenses = state.expenses;

  if (results.length === 0) {
    area.innerHTML = '';
    return;
  }

  // 결과 테이블
  let html = '<div class="table-wrapper"><table class="result-table">';

  // 헤더
  html += '<thead><tr><th>참가자</th>';
  expenses.forEach(exp => {
    html += `<th>${escapeHtml(exp.name || '미입력')}</th>`;
  });
  html += '<th>총 분담금</th><th>정산금액</th></tr></thead>';

  // 본문
  html += '<tbody>';
  results.forEach(r => {
    html += `<tr><td>${escapeHtml(r.name)}</td>`;
    expenses.forEach(exp => {
      const val = r.shares[exp.id] || 0;
      html += `<td>${val > 0 ? formatNumber(val) : '-'}</td>`;
    });
    html += `<td>${formatNumber(r.totalShare)}</td>`;

    const cls = r.settlement > 0 ? 'amount-pay' : r.settlement < 0 ? 'amount-receive' : 'amount-zero';
    const label = r.settlement > 0 ? '낼 돈' : r.settlement < 0 ? '받을 돈' : '정산 완료';
    const displayAmount = r.settlement === 0 ? '0' : formatNumber(Math.abs(r.settlement));
    html += `<td class="${cls}">${displayAmount} (${label})</td>`;
    html += '</tr>';
  });

  // 합계 행
  html += `<tr class="total-row"><td>합계</td>`;
  expenses.forEach(exp => {
    html += `<td>${formatNumber(exp.amount)}</td>`;
  });
  const totalShare = results.reduce((s, r) => s + r.totalShare, 0);
  html += `<td>${formatNumber(totalShare)}</td>`;
  html += '<td>-</td></tr>';

  html += '</tbody></table></div>';

  // 정산 요약
  const payers = results.filter(r => r.settlement > 0).sort((a, b) => b.settlement - a.settlement);
  const receivers = results.filter(r => r.settlement < 0).sort((a, b) => a.settlement - b.settlement);

  if (payers.length > 0 || receivers.length > 0) {
    html += '<div class="settlement-summary"><h3>💰 정산 요약</h3><ul>';

    const payersCopy = payers.map(p => ({ name: p.name, amount: p.settlement }));
    const receiversCopy = receivers.map(r => ({ name: r.name, amount: Math.abs(r.settlement) }));

    let pi = 0, ri = 0;
    while (pi < payersCopy.length && ri < receiversCopy.length) {
      const transfer = Math.min(payersCopy[pi].amount, receiversCopy[ri].amount);
      html += `<li>
        <strong style="color:#3182ce">${escapeHtml(payersCopy[pi].name)}</strong> →
        <strong style="color:#38a169">${escapeHtml(receiversCopy[ri].name)}</strong>에게
        <strong style="color:#e53e3e">${formatNumber(transfer)}원</strong> 송금
      </li>`;

      payersCopy[pi].amount -= transfer;
      receiversCopy[ri].amount -= transfer;

      if (payersCopy[pi].amount === 0) pi++;
      if (receiversCopy[ri].amount === 0) ri++;
    }

    html += '</ul></div>';
  }

  area.innerHTML = html;
}

// ============================================
// 데이터 저장/불러오기
// ============================================

function saveToStorage() {
  localStorage.setItem('fishingTripCalc', JSON.stringify(state));
}

function loadFromStorage() {
  const saved = localStorage.getItem('fishingTripCalc');
  if (saved) {
    try {
      const data = JSON.parse(saved);
      state.tripName = data.tripName || '';
      state.participants = data.participants || [];
      state.expenses = (data.expenses || []).map(exp => ({
        ...exp,
        payer: exp.payer || (state.participants[0] || ''),
        splitAll: exp.splitAll !== undefined ? exp.splitAll : true
      }));

      // v1 → v2 마이그레이션: actualPayments가 있으면 무시 (payer로 대체)
    } catch {
      // 파싱 실패 시 기본값 유지
    }
  }
}

function downloadJSON() {
  const data = JSON.stringify(state, null, 2);
  const blob = new Blob([data], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `출조정산_${state.tripName || '무제'}_${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function uploadJSON(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      if (!data.participants || !Array.isArray(data.participants)) {
        alert('올바른 정산 데이터 파일이 아닙니다.');
        return;
      }

      state.tripName = data.tripName || '';
      state.participants = data.participants || [];
      state.expenses = (data.expenses || []).map(exp => ({
        ...exp,
        payer: exp.payer || (state.participants[0] || ''),
        splitAll: exp.splitAll !== undefined ? exp.splitAll : true
      }));

      saveToStorage();
      renderAll();
      alert('데이터를 불러왔습니다.');
    } catch {
      alert('파일을 읽을 수 없습니다. JSON 형식을 확인해주세요.');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
}

function resetAll() {
  if (!confirm('모든 데이터를 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.')) return;

  state = {
    tripName: '',
    participants: [],
    expenses: []
  };

  saveToStorage();
  renderAll();
}

// ============================================
// 유틸리티
// ============================================

function formatNumber(num) {
  return num.toLocaleString('ko-KR');
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function escapeJs(str) {
  return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
