# 국어 시험지 만들기

지문·발문·〈보기〉·선지를 블록으로 만들고, 글자를 끌어 선택해 밑줄·㉠·ⓐ·[A]·네모를 붙인 뒤,
보관함의 문항을 시험지로 끌어 조립해 한글(.hwpx)·Word(.docx)·PDF로 내보내는 프로그램입니다.
서버가 없고, 모든 내용은 이 기기(IndexedDB)에만 저장됩니다. 외부로 나가는 요청은 없습니다.

## 실행

```bash
npm ci
npm run dev        # 개발 서버
npm run build      # dist/ 에 오프라인 PWA 빌드
npm run preview    # 빌드 결과를 보안 헤더와 함께 미리 보기(http://localhost:4173)
npm test           # 단위 테스트(Vitest)
npm run e2e        # 브라우저 테스트(Playwright)
```

## 구조

| 폴더 | 내용 |
|---|---|
| `src/model` | 데이터 타입·zod 검증, 허용 목록 정리(sanitize), 번호 매기기, 공통 인쇄 설정(`print.ts`) |
| `src/editor` | TipTap 확장(밑줄·`symbolMark`·`bracketSection`·`box`·표), 떠 있는 서식 툴바, 제작 칸 |
| `src/library` | 보관함(가상 스크롤, 여러 개 선택, 끌기) |
| `src/exam` | 쪽 나눔 엔진(`paginate.ts`), 실측 레이아웃(`layout.tsx`), 미리보기, 구성 목록 |
| `src/export` | 중간 표현(`flatten.ts`) → `.hwpx`(OWPML 직접 생성) · `.docx` · 복사용 HTML · PDF(인쇄) |
| `src/storage` | IndexedDB, PBKDF2(25만 회)+AES-256-GCM, 백업·불러오기, 파일 저장 어댑터(웹/Tauri) |
| `src/ui` | 레이아웃, 상단 바, 대화상자·알림, 설정, 첫 실행 안내 |

미리보기·PDF·.hwpx·.docx는 `printConfig(exam)` 하나(여백·글꼴·크기·줄 간격)를 함께 씁니다.
PDF는 미리보기와 같은 쪽 DOM을 그대로 인쇄하므로 쪽 수가 같습니다.

## 배포할 때(보안 헤더)

`dist/index.html`에는 CSP 메타 태그가 들어 있습니다. 서버에서 헤더도 줄 수 있다면 `vite.config.ts`의
`CSP`(페이지)와 `SW_CSP`(`sw.js`만: 같은 출처 파일을 미리 받기 위해 `connect-src 'self'`)를 그대로 쓰세요.
서비스 워커에 `connect-src 'none'`을 주면 오프라인 캐시가 만들어지지 않습니다.

## 데스크톱(Tauri)

파일 저장은 `src/storage/files.ts`의 어댑터로 분리되어 있습니다. Tauri에서 `withGlobalTauri`와
dialog·fs 플러그인을 켜면 자동으로 Tauri 구현을 씁니다. PDF 직접 저장은 Rust 쪽에 `print_to_pdf`
명령(웹뷰 인쇄 → PDF)을 구현해 연결하세요.

## 확인한 것

- `.hwpx`: OWPML 스키마(KS X 6101) 검증과 패키지 검증 통과(python-hwpx 검증기 사용).
- `.docx`: python-docx로 열림, LibreOffice로 PDF 변환해 모양 확인.
- 실제 한글·Word 프로그램에서는 이 환경에서 열어 보지 못했습니다. 처음 쓸 때 한 번 열어 확인해 주세요.
