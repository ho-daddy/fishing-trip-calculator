// ============================================
// 출조 정산 계산기 - 메인 스크립트
// ============================================

// 앱 상태
let state = {
  tripName: '',
  participants: [],
  expenses: [],
  actualPayments: {}
};

// ============================================
// 초기화
// ============================================

document.addEventListener('DOMContentLoaded', () => {
  loadFromStorage();
  renderAll();

  // 출조 이름 변경 시 자동 저장
  document.getElementById('tripName').addEventListener('input', (e) => {
    state.tripName = e.target.value;
    saveToStorage();
  });

  // 참가자 입력에서 엔터키 지원
  document.getElementById('participantInput').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') addParticipant();
  });
});

// ============================================
// 참가자 관리
// ============================================

function addParticipant() {
  const input = document.getElementById('participantInput');
  const name = input.value.trim();

  if (!name) return;
  if (state.participants.includes(name)) {
    alert('이미 등록된 참가자입니다.');
    return;
  }

  state.participants.push(name);
  state.actualPayments[name] = 0;
  input.value = '';
  input.focus();

  saveToStorage();
  renderAll();
}

function removeParticipant(name) {
  if (!confirm(`"${name}" 참가자를 삭제하시겠습니까?`)) return;

  state.participants = state.participants.filter(p => p !== name);
  delete state.actualPayments[name];

  // 지출항목의 분담자 목록에서도 제거
  state.expenses.forEach(exp => {
    exp.participants = exp.participants.filter(p => p !== name);
  });

  saveToStorage();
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
    participants: [...state.participants] // 기본: 전원 참가
  });

  saveToStorage();
  renderExpenses();
}

function removeExpense(id) {
  state.expenses = state.expenses.filter(e => e.id !== id);
  saveToStorage();
  renderExpenses();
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
}

// ============================================
// 실지출 관리
// ============================================

function updateActualPayment(name, value) {
  state.actualPayments[name] = Number(value) || 0;
  saveToStorage();
}

// ============================================
// 정산 계산
// ============================================

function calculate() {
  if (state.participants.length === 0) {
    alert('참가자를 먼저 등록해주세요.');
    return;
  }

  if (state.expenses.length === 0) {
    alert('지출항목을 먼저 추가해주세요.');
    return;
  }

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

  // 참가자별 총 분담금, 실지출, 정산금액 계산
  const results = state.participants.map(name => {
    const shares = breakdown[name];
    const totalShare = Object.values(shares).reduce((sum, v) => sum + v, 0);
    const actualPaid = state.actualPayments[name] || 0;
    const settlement = totalShare - actualPaid;

    return { name, shares, totalShare, actualPaid, settlement };
  });

  renderResult(results);
}

// ============================================
// 렌더링 함수들
// ============================================

function renderAll() {
  document.getElementById('tripName').value = state.tripName;
  renderParticipants();
  renderExpenses();
  renderActualPayments();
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
  container.innerHTML = state.expenses.map((exp, idx) => `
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
            onchange="updateExpenseAmount(${exp.id}, this.value)"
            placeholder="0" min="0">
        </div>
      </div>
      <label>분담자 선택</label>
      <div class="checkbox-group">
        ${state.participants.map(name => `
          <label>
            <input type="checkbox"
              ${exp.participants.includes(name) ? 'checked' : ''}
              onchange="toggleExpenseParticipant(${exp.id}, '${escapeJs(name)}')">
            ${escapeHtml(name)}
          </label>
        `).join('')}
      </div>
      ${state.participants.length === 0 ? '<p style="color:#a0aec0;font-size:0.85rem;margin-top:6px;">참가자를 먼저 등록해주세요.</p>' : ''}
    </div>
  `).join('');
}

function renderActualPayments() {
  const container = document.getElementById('actualPaymentList');

  if (state.participants.length === 0) {
    container.innerHTML = '<p style="color:#a0aec0;font-size:0.9rem;">참가자를 먼저 등록해주세요.</p>';
    return;
  }

  container.innerHTML = state.participants.map(name => `
    <div class="payment-row">
      <span>${escapeHtml(name)}</span>
      <input type="number" value="${state.actualPayments[name] || ''}"
        onchange="updateActualPayment('${escapeJs(name)}', this.value)"
        placeholder="0" min="0">
      <span style="color:#a0aec0;font-size:0.85rem;">원</span>
    </div>
  `).join('');
}

function renderResult(results) {
  const area = document.getElementById('resultArea');
  const expenses = state.expenses;

  if (results.length === 0) {
    area.innerHTML = '';
    return;
  }

  // 총합 계산
  const totalExpenseAmount = expenses.reduce((s, e) => s + e.amount, 0);
  const totalActualPaid = results.reduce((s, r) => s + r.actualPaid, 0);

  // 결과 테이블
  let html = '<div class="table-wrapper"><table class="result-table">';

  // 헤더
  html += '<thead><tr><th>참가자</th>';
  expenses.forEach(exp => {
    html += `<th>${escapeHtml(exp.name || '미입력')}</th>`;
  });
  html += '<th>총 분담금</th><th>실지출</th><th>정산금액</th></tr></thead>';

  // 본문
  html += '<tbody>';
  results.forEach(r => {
    html += `<tr><td>${escapeHtml(r.name)}</td>`;
    expenses.forEach(exp => {
      const val = r.shares[exp.id] || 0;
      html += `<td>${val > 0 ? formatNumber(val) : '-'}</td>`;
    });
    html += `<td>${formatNumber(r.totalShare)}</td>`;
    html += `<td>${formatNumber(r.actualPaid)}</td>`;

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
  html += `<td>${formatNumber(totalActualPaid)}</td>`;
  html += '<td>-</td></tr>';

  html += '</tbody></table></div>';

  // 정산 요약 (누가 누구에게 얼마)
  const payers = results.filter(r => r.settlement > 0).sort((a, b) => b.settlement - a.settlement);
  const receivers = results.filter(r => r.settlement < 0).sort((a, b) => a.settlement - b.settlement);

  if (payers.length > 0 || receivers.length > 0) {
    html += '<div class="settlement-summary"><h3>정산 요약</h3><ul>';

    // 간단한 정산 알고리즘: 많이 내야 할 사람 → 많이 받을 사람 순서로 매칭
    const payersCopy = payers.map(p => ({ name: p.name, amount: p.settlement }));
    const receiversCopy = receivers.map(r => ({ name: r.name, amount: Math.abs(r.settlement) }));

    let pi = 0, ri = 0;
    while (pi < payersCopy.length && ri < receiversCopy.length) {
      const transfer = Math.min(payersCopy[pi].amount, receiversCopy[ri].amount);
      html += `<li><strong>${escapeHtml(payersCopy[pi].name)}</strong> → <strong>${escapeHtml(receiversCopy[ri].name)}</strong>에게 <strong>${formatNumber(transfer)}원</strong> 송금</li>`;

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
      state = JSON.parse(saved);
      // 하위 호환: actualPayments가 없으면 초기화
      if (!state.actualPayments) state.actualPayments = {};
      if (!state.expenses) state.expenses = [];
      if (!state.participants) state.participants = [];
    } catch {
      // 저장 데이터 파싱 실패 시 기본값 유지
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
      state = data;
      saveToStorage();
      renderAll();
      alert('데이터를 불러왔습니다.');
    } catch {
      alert('파일을 읽을 수 없습니다. JSON 형식을 확인해주세요.');
    }
  };
  reader.readAsText(file);

  // 같은 파일 재업로드 허용
  event.target.value = '';
}

function resetAll() {
  if (!confirm('모든 데이터를 초기화하시겠습니까?\n이 작업은 되돌릴 수 없습니다.')) return;

  state = {
    tripName: '',
    participants: [],
    expenses: [],
    actualPayments: {}
  };

  saveToStorage();
  renderAll();

  // 결과 영역 초기화
  document.getElementById('resultArea').innerHTML = '';
}

// ============================================
// 유틸리티
// ============================================

// 숫자 포맷 (천단위 콤마)
function formatNumber(num) {
  return num.toLocaleString('ko-KR');
}

// HTML 이스케이프 (XSS 방지)
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// JavaScript 문자열 이스케이프 (인라인 이벤트 핸들러용)
function escapeJs(str) {
  return str.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
