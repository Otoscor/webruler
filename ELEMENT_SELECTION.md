# 중첩된 요소 선택 문제와 해결 방법

## 🎯 문제: 레고 블록 안에 레고 블록이 있어요!

### 실제 웹페이지 구조

```
┌─────────────────────────────────┐
│ Container (큰 상자)             │
│  ┌───────────────────────────┐  │
│  │ Card (중간 상자)          │  │
│  │  ┌─────────────────────┐  │  │
│  │  │ 제목 (작은 상자)    │  │  │
│  │  └─────────────────────┘  │  │
│  │  텍스트 내용               │  │
│  └───────────────────────────┘  │
└─────────────────────────────────┘
```

**문제:**
"제목"을 클릭하면 실제로는 3개 블록이 모두 클릭됩니다!
- 제목 (h2 태그)
- Card (div)
- Container (div)

---

## 🤔 어떤 블록을 선택해야 할까?

### 브라우저의 기본 동작

```javascript
document.elementFromPoint(x, y)
```

이 명령은 **가장 위에 있는(가장 앞쪽) 요소**를 선택합니다.

```
마우스 클릭
    ↓
  [제목]  ← 이게 선택됨 (맨 앞)
  [Card]
[Container]
```

**하지만...** 사용자가 원하는 건 Card일 수도 있어요!

---

## 💡 해결 방법들

### 방법 1: Hover 시 하이라이트 보여주기 (가장 직관적) ⭐

사용자가 클릭하기 전에 **어떤 블록이 선택될지** 미리 보여줍니다.

```javascript
document.addEventListener('mousemove', (e) => {
  // 마우스 아래 요소 찾기
  const element = document.elementFromPoint(e.clientX, e.clientY);

  // 파란 테두리로 미리 표시
  element.style.outline = '2px solid blue';
});
```

**사용자 경험:**
```
마우스 이동 → 파란 테두리 표시 → "아, 이게 선택되겠구나!"
```

---

### 방법 2: 부모/자식 전환 키 (Figma 스타일) ⭐⭐

특정 키를 누르면 부모 또는 자식 요소로 이동합니다.

```
초기: [제목] 선택

↑키 누름 → [Card] 선택
↑키 누름 → [Container] 선택

↓키 누름 → [Card] 선택
↓키 누름 → [제목] 선택
```

**구현:**
```javascript
let 선택된요소 = document.elementFromPoint(x, y);

document.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowUp') {
    // 부모로 이동
    선택된요소 = 선택된요소.parentElement;
  }
  if (e.key === 'ArrowDown') {
    // 첫 번째 자식으로 이동
    선택된요소 = 선택된요소.firstElementChild;
  }
});
```

---

### 방법 3: Ctrl/Cmd 클릭으로 더 깊이 선택

```
일반 클릭 → 맨 위 요소 선택
Ctrl + 클릭 → 한 단계 아래 요소 선택
Ctrl + 클릭 → 또 한 단계 아래...
```

**구현:**
```javascript
function getElementAtDepth(x, y, depth) {
  // 임시로 위쪽 요소들 숨기기
  const elements = [];

  for (let i = 0; i <= depth; i++) {
    const el = document.elementFromPoint(x, y);
    elements.push(el);

    if (i < depth) {
      el.style.pointerEvents = 'none';  // 임시로 클릭 차단
    }
  }

  // 복구
  elements.forEach(el => el.style.pointerEvents = '');

  return elements[depth];
}

// 사용
document.addEventListener('click', (e) => {
  if (e.ctrlKey) {
    현재깊이++;
    선택된요소 = getElementAtDepth(e.clientX, e.clientY, 현재깊이);
  } else {
    현재깊이 = 0;
    선택된요소 = document.elementFromPoint(e.clientX, e.clientY);
  }
});
```

---

### 방법 4: 선택 후보 목록 표시

클릭하면 겹쳐진 모든 요소를 메뉴로 보여줍니다.

```
클릭!
    ↓
┌─────────────────┐
│ 선택할 요소:    │
│ ☐ h2 (제목)     │
│ ☐ div.card      │
│ ☐ div.container │
└─────────────────┘
```

**구현:**
```javascript
function getAllElementsAtPoint(x, y) {
  const elements = [];
  let currentElement = document.elementFromPoint(x, y);

  // 부모를 따라 올라가면서 수집
  while (currentElement && currentElement !== document.body) {
    elements.push(currentElement);
    currentElement = currentElement.parentElement;
  }

  return elements;
}

document.addEventListener('click', (e) => {
  const 후보들 = getAllElementsAtPoint(e.clientX, e.clientY);
  showSelectionMenu(후보들);  // 메뉴 표시
});
```

---

### 방법 5: 마우스 휠로 깊이 조절 (실험적)

```
마우스 오버 + 휠 위 → 부모 요소로
마우스 오버 + 휠 아래 → 자식 요소로
```

---

## 🎨 추천 UX 조합

### Phase 1 (MVP): 간단하고 명확하게

```
1. Hover → 파란 테두리로 미리 보기
2. 클릭 → 선택
3. ↑/↓ 키 → 부모/자식으로 이동
4. ESC → 선택 해제
```

**장점:**
- 직관적: 무엇이 선택될지 미리 보임
- 수정 가능: 잘못 선택해도 키로 조정
- 키보드 친화적: 손을 마우스에서 떼지 않아도 됨

### 시각적 피드백

```
┌─────────────────────────────────┐
│ Container                       │
│  ┌───────────────────────────┐  │
│  │ Card (선택됨) ✓           │  │ ← 파란 테두리 (2px solid)
│  │  ┌─────────────────────┐  │  │
│  │  │ 제목                │  │  │
│  │  └─────────────────────┘  │  │
│  └───────────────────────────┘  │
└─────────────────────────────────┘

화면 오른쪽 상단:
┌──────────────────┐
│ div.card         │ ← 현재 선택된 요소 표시
│ ↑ Container      │ ← 부모 힌트
│ ↓ h2            │ ← 자식 힌트
└──────────────────┘
```

---

## 🔧 구현 상세

### 전체 선택 시스템 코드

```javascript
class ElementSelector {
  constructor() {
    this.selectedElement = null;
    this.hoveredElement = null;
    this.setupListeners();
  }

  setupListeners() {
    // 1. Hover 프리뷰
    document.addEventListener('mousemove', (e) => {
      if (this.selectedElement) return;  // 이미 선택된 상태면 무시

      this.hoveredElement = document.elementFromPoint(e.clientX, e.clientY);
      this.showHoverHighlight(this.hoveredElement);
    });

    // 2. 클릭으로 선택
    document.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();

      this.selectedElement = document.elementFromPoint(e.clientX, e.clientY);
      this.showSelectionHighlight(this.selectedElement);
    });

    // 3. 부모/자식 이동
    document.addEventListener('keydown', (e) => {
      if (!this.selectedElement) return;

      if (e.key === 'ArrowUp' && this.selectedElement.parentElement) {
        // 부모로 이동
        this.selectedElement = this.selectedElement.parentElement;
        this.showSelectionHighlight(this.selectedElement);
      }

      if (e.key === 'ArrowDown' && this.selectedElement.firstElementChild) {
        // 자식으로 이동
        this.selectedElement = this.selectedElement.firstElementChild;
        this.showSelectionHighlight(this.selectedElement);
      }

      if (e.key === 'Escape') {
        // 선택 해제
        this.clearSelection();
      }
    });
  }

  showHoverHighlight(element) {
    // 기존 하이라이트 제거
    document.querySelectorAll('.webruler-hover').forEach(el => {
      el.classList.remove('webruler-hover');
    });

    // 새 하이라이트 추가
    element.classList.add('webruler-hover');
  }

  showSelectionHighlight(element) {
    // 기존 선택 제거
    document.querySelectorAll('.webruler-selected').forEach(el => {
      el.classList.remove('webruler-selected');
    });

    // 새 선택 표시
    element.classList.add('webruler-selected');

    // 요소 정보 표시
    this.showElementInfo(element);
  }

  showElementInfo(element) {
    const info = {
      tag: element.tagName.toLowerCase(),
      class: element.className,
      id: element.id,
      parent: element.parentElement?.tagName.toLowerCase(),
      child: element.firstElementChild?.tagName.toLowerCase()
    };

    console.log('선택된 요소:', info);
    // UI에 표시하는 로직 추가
  }

  clearSelection() {
    this.selectedElement = null;
    document.querySelectorAll('.webruler-selected').forEach(el => {
      el.classList.remove('webruler-selected');
    });
  }
}

// 초기화
const selector = new ElementSelector();
```

### CSS 스타일

```css
/* Hover 프리뷰 (점선) */
.webruler-hover {
  outline: 2px dashed #0066FF !important;
  outline-offset: 2px;
}

/* 선택됨 (실선) */
.webruler-selected {
  outline: 2px solid #0066FF !important;
  outline-offset: 2px;
  background: rgba(0, 102, 255, 0.05) !important;
}
```

---

## 🎯 특수 케이스 처리

### 1. 무시해야 할 요소들

```javascript
const IGNORE_TAGS = ['html', 'body', 'script', 'style', 'meta'];

function isValidElement(element) {
  return element
    && !IGNORE_TAGS.includes(element.tagName.toLowerCase())
    && element.offsetWidth > 0  // 보이는 요소만
    && element.offsetHeight > 0;
}
```

### 2. 너무 작은 요소 필터링

```javascript
function isSelectableSize(element) {
  const rect = element.getBoundingClientRect();
  return rect.width >= 10 && rect.height >= 10;  // 최소 10px
}
```

### 3. WebRuler 자체 UI 제외

```javascript
function isWebRulerElement(element) {
  return element.classList.contains('webruler-ui')
    || element.closest('.webruler-ui');
}

// 클릭 시 확인
if (isWebRulerElement(element)) {
  return;  // WebRuler UI는 선택 불가
}
```

---

## 📊 각 방법 비교

| 방법 | 직관성 | 구현 난이도 | 추천도 |
|------|--------|-------------|--------|
| Hover 하이라이트 | ⭐⭐⭐⭐⭐ | 쉬움 | ✅ MVP 필수 |
| ↑/↓ 키 이동 | ⭐⭐⭐⭐ | 쉬움 | ✅ MVP 필수 |
| Ctrl 클릭 깊이 | ⭐⭐⭐ | 중간 | Phase 2 |
| 후보 목록 | ⭐⭐ | 어려움 | Phase 3 |
| 마우스 휠 | ⭐⭐ | 쉬움 | 실험적 |

---

## 🎉 정리

**문제:** 레고 블록이 겹쳐있어서 원하는 것을 선택하기 어렵다

**해결:**
1. **마우스 오버** → 파란 테두리로 "이게 선택될 거야" 미리 보여주기
2. **클릭** → 선택 확정
3. **↑ 키** → "아 너무 작은 거 선택했네" → 부모로 이동
4. **↓ 키** → "너무 큰 거 선택했네" → 자식으로 이동
5. **ESC** → 선택 해제

이렇게 하면 사용자가 **정확히 원하는 레고 블록**을 선택할 수 있습니다! 🎯
