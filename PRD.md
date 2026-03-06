# WebRuler - PRD (Product Requirements Document)

웹 디자이너를 위한 Figma 스타일 간격 측정 Chrome Extension

## 1. 개요

### 1.1 제품 비전
웹 브라우저에서 Figma의 Alt(Option) 키 기능처럼 요소 간 간격을 실시간으로 측정할 수 있는 Chrome Extension

### 1.2 대상 사용자
- 웹 디자이너
- 프론트엔드 개발자
- QA 엔지니어 (디자인 검수 시)

### 1.3 핵심 가치
- 개발된 웹페이지가 디자인 시안과 일치하는지 빠르게 검증
- 별도 도구 없이 브라우저에서 바로 측정 가능

---

## 2. 기능 요구사항

### 2.1 핵심 기능 (MVP)

| 기능 | 설명 | 우선순위 |
|------|------|----------|
| Hover 프리뷰 | 마우스 오버 시 선택될 요소를 점선 테두리로 미리 표시 | P0 |
| 요소 선택 | 클릭으로 기준 요소 선택 (실선 테두리) | P0 |
| 부모/자식 네비게이션 | ↑/↓ 키로 중첩된 요소 간 이동 | P0 |
| 간격 표시 | Alt + Hover 시 선택 요소와 hover 요소 간 거리 표시 | P0 |
| 거리 시각화 | 빨간색 선 + 픽셀 값 레이블 표시 | P0 |
| 선택 해제 | ESC 키로 선택 해제 | P0 |
| 확장 토글 | 툴바 아이콘으로 On/Off | P0 |

### 2.2 추가 기능 (Phase 2)

| 기능 | 설명 | 우선순위 |
|------|------|----------|
| 요소 정보 패널 | 선택된 요소의 태그명, 클래스, 부모/자식 정보 표시 | P1 |
| 요소 크기 표시 | 선택한 요소의 width/height 표시 | P1 |
| 패딩/마진 표시 | 요소 내부 padding, 외부 margin 시각화 | P1 |
| 단위 전환 | px / rem / % 단위 전환 | P1 |
| Ctrl + 클릭 깊이 선택 | Ctrl 클릭으로 중첩된 하위 요소 선택 | P1 |
| 가이드라인 | 수평/수직 정렬 가이드라인 표시 | P2 |
| 선택 후보 목록 | 겹쳐진 요소들을 목록으로 표시하여 선택 | P2 |
| 스크린샷 | 측정 결과 포함 스크린샷 저장 | P2 |

---

## 3. 기술 검토

### 3.1 Chrome Extension 구조

```
webruler/
├── manifest.json          # Extension 설정 (Manifest V3)
├── background.js          # Service Worker
├── content/
│   ├── content.js         # 페이지에 주입되는 스크립트
│   └── content.css        # 측정 UI 스타일
├── popup/
│   ├── popup.html         # 팝업 UI
│   ├── popup.js
│   └── popup.css
├── icons/
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── utils/
    └── measure.js         # 측정 로직
```

### 3.2 핵심 기술 구현

#### 3.2.1 요소 간 거리 측정
```javascript
// getBoundingClientRect()로 요소 위치 계산
function measureDistance(element1, element2) {
  const rect1 = element1.getBoundingClientRect();
  const rect2 = element2.getBoundingClientRect();

  return {
    top: rect2.top - rect1.bottom,    // 위쪽 간격
    bottom: rect1.top - rect2.bottom, // 아래쪽 간격
    left: rect2.left - rect1.right,   // 왼쪽 간격
    right: rect1.left - rect2.right   // 오른쪽 간격
  };
}
```

#### 3.2.2 Alt 키 + Hover 감지
```javascript
document.addEventListener('keydown', (e) => {
  if (e.altKey) isAltPressed = true;
});

document.addEventListener('mousemove', (e) => {
  if (isAltPressed && selectedElement) {
    const hoveredElement = document.elementFromPoint(e.clientX, e.clientY);
    showMeasurement(selectedElement, hoveredElement);
  }
});
```

#### 3.2.3 중첩된 요소 선택 처리
```javascript
// Hover 프리뷰 - 선택될 요소 미리 보기
document.addEventListener('mousemove', (e) => {
  if (!selectedElement) {
    const element = document.elementFromPoint(e.clientX, e.clientY);
    if (isValidElement(element)) {
      showHoverPreview(element);  // 점선 테두리
    }
  }
});

// 부모/자식 네비게이션
document.addEventListener('keydown', (e) => {
  if (!selectedElement) return;

  if (e.key === 'ArrowUp' && selectedElement.parentElement) {
    // 부모 요소로 이동
    selectedElement = selectedElement.parentElement;
    updateSelection(selectedElement);
  }

  if (e.key === 'ArrowDown' && selectedElement.firstElementChild) {
    // 자식 요소로 이동
    selectedElement = selectedElement.firstElementChild;
    updateSelection(selectedElement);
  }

  if (e.key === 'Escape') {
    clearSelection();
  }
});

// 유효한 요소인지 검증
function isValidElement(element) {
  const IGNORE_TAGS = ['html', 'body', 'script', 'style'];
  return element
    && !IGNORE_TAGS.includes(element.tagName.toLowerCase())
    && !element.classList.contains('webruler-ui')  // WebRuler UI 제외
    && element.offsetWidth > 0
    && element.offsetHeight > 0;
}
```

#### 3.2.4 오버레이 시각화
```javascript
// SVG 또는 absolute positioned div로 측정선 렌더링
function drawMeasureLine(x1, y1, x2, y2, distance) {
  const line = document.createElement('div');
  line.className = 'webruler-line';
  // ... 위치 및 스타일 설정
  overlay.appendChild(line);
}
```

### 3.3 기술적 가능성 ✅

| 항목 | 가능 여부 | 비고 |
|------|-----------|------|
| DOM 요소 위치 읽기 | ✅ | getBoundingClientRect() API |
| 키보드 이벤트 감지 | ✅ | Content Script에서 가능 |
| 마우스 위치 추적 | ✅ | mousemove 이벤트 |
| 오버레이 렌더링 | ✅ | DOM 요소 동적 생성 |
| 크로스 오리진 iframe | ⚠️ | 제한적 (동일 출처만 측정 가능) |

### 3.4 제약 사항

1. **iframe 제한**: 크로스 오리진 iframe 내부 요소는 접근 불가
2. **Shadow DOM**: 일부 웹 컴포넌트는 측정 어려울 수 있음
3. **Canvas/WebGL**: 내부 요소 측정 불가 (하나의 요소로 인식)
4. **브라우저 단축키 충돌**: Alt 키가 브라우저 메뉴 활성화할 수 있음
5. **중첩 요소**: 기본적으로 맨 앞 요소만 선택되므로 부모/자식 네비게이션 필수

### 3.5 중첩 요소 선택 전략

웹페이지는 요소가 여러 겹 중첩되어 있어 사용자가 원하는 요소를 선택하기 어려울 수 있습니다.

#### 문제 예시
```html
<div class="container">       ← 클릭하면
  <div class="card">          ← 이 중에서
    <h2>제목</h2>             ← 제목만 선택됨 (맨 앞)
  </div>
</div>
```

#### 해결 방법
1. **Hover 프리뷰**: 클릭하기 전 점선으로 미리 보기
2. **키보드 네비게이션**: ↑(부모), ↓(자식) 키로 이동
3. **즉시 수정 가능**: 잘못 선택해도 키로 빠르게 조정

이 방식은 Figma의 선택 시스템과 유사하여 디자이너에게 친숙합니다.

---

## 4. 사용자 플로우

### 4.1 기본 측정 플로우
```
[Extension 활성화]
       ↓
[웹페이지에서 마우스 이동] → 파란색 점선 테두리로 프리뷰
       ↓
[원하는 요소 클릭] → 기준 요소 선택 (파란색 실선 테두리)
       ↓
[Alt 키 누르고 다른 요소에 마우스 hover]
       ↓
[실시간 거리 표시] → 빨간색 선 + "24px" 레이블
       ↓
[Alt 키 해제] → 측정선 숨김
       ↓
[ESC] → 선택 해제
```

### 4.2 중첩된 요소 선택 플로우
```
[요소 클릭] → 맨 앞 요소 선택 (예: 제목)
       ↓
[↑ 키] → 부모 요소로 이동 (예: 카드)
       ↓
[↑ 키] → 더 상위 부모로 이동 (예: 컨테이너)
       ↓
[↓ 키] → 다시 자식 요소로 이동 (예: 카드)
       ↓
[원하는 요소 확정] → Alt + 마우스로 측정 시작
```

### 4.3 빠른 수정 시나리오
```
[요소 클릭] → "어? 너무 작은 거 선택했네"
       ↓
[↑ 키 1-2회] → "이게 원하던 거야!"
       ↓
[Alt + 마우스] → 측정 시작
```

---

## 5. UI/UX 명세

### 5.1 Hover 프리뷰 (선택 전)
- 2px 파란색(#0066FF) 점선 테두리
- outline-offset: 2px
- 배경: 투명
- **목적**: 클릭하기 전 "이 요소가 선택될 거야" 미리 보기

### 5.2 선택된 요소
- 2px 파란색(#0066FF) 실선 테두리
- outline-offset: 2px
- 배경: rgba(0, 102, 255, 0.05)
- **추가**: 우측 상단에 요소 정보 표시 (예: "div.card")

### 5.3 Alt + Hover 시 타겟 요소
- 2px 파란색 점선 테두리
- 배경: 투명

### 5.4 측정선
- 색상: #FF0000 (빨간색)
- 두께: 1px
- 양 끝단: 세로선 (|---|)
- 스타일: solid

### 5.5 거리 레이블
- 배경: #FF0000
- 텍스트: #FFFFFF, 12px, bold
- 패딩: 2px 6px
- 위치: 측정선 중앙
- border-radius: 2px

### 5.6 요소 정보 패널 (Phase 2)
- 위치: 화면 우측 상단 고정
- 배경: rgba(0, 0, 0, 0.8)
- 내용:
  - 현재 요소: `div.card#main`
  - 부모: `section.container` (↑로 이동 가능)
  - 자식: `h2.title` (↓로 이동 가능)
  - 크기: 320px × 240px

---

## 6. 개발 마일스톤

### Phase 1: MVP (1-2주)
- [ ] 프로젝트 구조 설정 (Manifest V3)
- [ ] **Hover 프리뷰 시스템**
  - [ ] mousemove 이벤트로 hover 요소 감지
  - [ ] 점선 테두리로 프리뷰 표시
  - [ ] WebRuler UI 요소 제외 필터링
- [ ] **요소 선택 기능**
  - [ ] click 이벤트로 요소 선택
  - [ ] 실선 테두리로 선택 표시
  - [ ] 유효하지 않은 요소(html, body, script 등) 필터링
- [ ] **부모/자식 네비게이션**
  - [ ] ArrowUp으로 부모 요소로 이동
  - [ ] ArrowDown으로 자식 요소로 이동
  - [ ] ESC로 선택 해제
- [ ] Alt + Hover 간격 측정
- [ ] 기본 시각화 (측정선 + 레이블)
- [ ] Extension 토글 On/Off

### Phase 2: 개선 (1주)
- [ ] **요소 정보 패널**
  - [ ] 현재 요소 태그명/클래스/ID 표시
  - [ ] 부모/자식 요소 정보 표시
  - [ ] 크기 정보 표시
- [ ] **고급 선택 기능**
  - [ ] Ctrl + 클릭으로 깊이 선택
  - [ ] 선택 후보 목록 UI
- [ ] padding/margin 시각화
- [ ] 단위 전환 (px/rem)

### Phase 3: 고도화
- [ ] 설정 페이지
- [ ] 스크린샷 기능
- [ ] 키보드 단축키 커스터마이징
- [ ] 최소 선택 가능 크기 설정 (기본 10px)

---

## 7. 경쟁 분석

| Extension | 특징 | 차별점 |
|-----------|------|--------|
| Page Ruler Redux | 드래그로 영역 측정 | Figma 스타일 UX 제공 |
| Dimensions | 요소 hover 시 크기 표시 | 요소 간 거리 측정 추가 |
| PerfectPixel | 이미지 오버레이 비교 | 실시간 간격 측정 |

**WebRuler 차별점**: Figma와 동일한 Alt + Hover UX로 디자이너 친숙한 경험

---

## 8. 성공 지표

- Chrome Web Store 설치 수
- 일간 활성 사용자 (DAU)
- 사용자 리뷰 평점 (4.5+ 목표)

---

## 9. 결론

### 구현 가능성: ✅ 가능

Chrome Extension의 Content Script를 통해 모든 핵심 기능 구현 가능합니다.
주요 API (`getBoundingClientRect`, 키보드/마우스 이벤트)는 모두 표준 Web API로 안정적입니다.

### 권장 기술 스택
- **Manifest**: V3 (최신 표준)
- **언어**: TypeScript (타입 안정성)
- **번들러**: Vite 또는 Webpack
- **UI**: Vanilla JS + CSS (경량화)

### 다음 단계
1. PRD 리뷰 및 범위 확정
2. 기술 스택 결정
3. MVP 개발 착수
