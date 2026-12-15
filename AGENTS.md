# figma-make-app

React + Vite + Tailwind CSS project running inside Figma Make.

## Vai trò các Repo trong Workspace

Workspace này làm việc song song với 4 repository. Mọi session cần nắm rõ vai trò từng repo trước khi đọc/sửa code hoặc chạy lệnh:

| Repo | Loại | Vai trò chính | Bản đồ kiến trúc |
| :--- | :--- | :--- | :--- |
| `BC1 Báo cáo quản lý thẻ xe` | Prototype / Workspace gốc | Repo gốc dùng để thử nghiệm, brainstorm, vẽ prototype phục vụ phân tích nghiệp vụ và thiết kế flow màn hình. | — |
| `vparking-cms-frontend-develop` | Production (FE CMS) | Repo production thật được clone về để kiểm chứng đội dev có đang làm đúng với wireframe/prototype hay không, và dùng để chạy auto test flow UI. | `docs/map-cms-frontend.md` |
| `vparking_edge_server-develop` | Production (Edge Server) | Repo production cho Edge Server. | `docs/map-edge-server.md` |
| `vparking_central_server-develop` | Production (Central Server) | Repo production cho CMS Central Server. | `docs/map-central-server.md` |

### Nguyên tắc làm việc giữa các repo
- Mọi thay đổi phục vụ brainstorm, dựng/chỉnh sửa prototype và mô phỏng flow màn hình đều thực hiện trong `BC1 Báo cáo quản lý thẻ xe`.
- Ba repo production (`vparking-cms-frontend-develop`, `vparking_edge_server-develop`, `vparking_central_server-develop`) được dùng để tham chiếu, đối chiếu kiểm chứng với prototype hoặc chạy auto test flow UI (đối với FE CMS). **Không tự ý chỉnh sửa mã nguồn trong các repo production** trừ khi người dùng yêu cầu trực tiếp và rõ ràng.
- **Đọc bản đồ kiến trúc trước khi quét repo production:** Khi cần tìm màn hình, API, schema hoặc luồng đồng bộ trong một repo production, hãy đọc file `docs/map-*.md` tương ứng trước để đi thẳng tới đúng file nguồn thay vì quét toàn bộ repo từ đầu. Khi đối chiếu chi tiết UI/logic nghiệp vụ, luôn mở đọc trực tiếp file nguồn thực tế để đảm bảo chính xác.
- **Lưu ý cấu trúc tải thủ công:** Hiện cả 3 repo production là bản tải thủ công (không có `.git`) và đều chứa thêm **1 cấp thư mục lồng cùng tên** ở bên trong (ví dụ `vparking-cms-frontend-develop/vparking-cms-frontend-develop/`). Mỗi khi người dùng tải lại bản mới, cần quét lại và cập nhật file `docs/map-*.md` tương ứng.

## Workspace Notes

Keep dated notes in notes/. Add one when a fact, decision or fix would otherwise be lost. Never delete notes. Mark old ones stale, or superseded by a newer one.

## Quy trình Gitflow

Repo áp dụng chuẩn **Gitflow** (chỉ áp dụng cho `BC1 Báo cáo quản lý thẻ xe`; không chỉnh sửa 3 repo production trừ khi được yêu cầu rõ ràng):

### Các nhánh & vai trò
- `main`: Nhánh production ổn định; tự động deploy lên GitHub Pages qua `.github/workflows/deploy.yml`. Chỉ nhận merge commit (`--no-ff`) từ `release/*` hoặc `hotfix/*`, kèm annotated tag SemVer (`vX.Y.Z`). Không commit hay push trực tiếp.
- `develop`: Nhánh tích hợp mặc định cho toàn bộ thay đổi đang phát triển. Mọi nhánh công việc hằng ngày đều tách từ `develop`.
- `feature/*`: Nhánh tính năng tách từ `develop` (ví dụ `feature/card-region-filter`). Sau khi xong, push nhánh `feature/*` lên `origin` (`git push -u origin feature/<ten>`), merge `--no-ff` vào `develop`, và **giữ lại** nhánh `feature/*` (không xóa sau khi merge) để lưu vết trên GitHub.
- `bugfix/*`, `chore/*`, `docs/*`: Nhánh công việc ngắn hạn tách từ `develop`. Sau khi xong, merge `--no-ff` vào `develop` rồi xóa nhánh.
- `release/vX.Y.Z`: Nhánh chuẩn bị phát hành tách từ `develop` (chỉ sửa bug nhỏ, cập nhật version/changelog). Hoàn tất thì merge `--no-ff` vào `main`, tạo tag `vX.Y.Z`, và merge ngược `--no-ff` về `develop` rồi xóa nhánh.
- `hotfix/*`: Nhánh sửa lỗi khẩn cấp trên production tách từ `main`. Hoàn tất thì merge `--no-ff` vào `main`, tạo patch tag `vX.Y.(Z+1)`, và merge ngược `--no-ff` về `develop` rồi xóa nhánh.

### Quy ước Commit & Hygiene
- Dùng Conventional Commits: `feat:`, `fix:`, `refactor:`, `docs:`, `test:`, `chore:`.
- Trước khi merge vào `develop` hoặc `main`: đảm bảo `git status` sạch, chạy kiểm tra liên quan (`npm run build` / các `npm test` phù hợp), và tuyệt đối không commit file dữ liệu/tài liệu binary local (`*.docx`, `data-import-*/`, `plans/`).

### Git Hooks
- Repo lưu nguồn hooks versioned tại `.githooks/` và cài vào `.git/hooks/` (không dùng `core.hooksPath`, để hook luôn hoạt động kể cả khi checkout `main` hoặc tag cũ), đồng thời giữ nguyên chuyển tiếp cho Git LFS (`post-checkout`, `post-commit`, `post-merge`, `pre-push`). Khi clone mới hoặc sau khi sửa `.githooks/`, chạy: `Copy-Item .githooks/* .git/hooks/ -Force` (PowerShell) hoặc `cp .githooks/* .git/hooks/` (bash).
- `pre-commit`: Chặn commit trực tiếp trên `main` (chỉ cho phép kết thúc merge commit khi có `MERGE_HEAD`).
- `pre-push`: Chặn xóa hoặc force-push lên `main` và `develop`; chặn push lên `main` nếu commit đầu không phải merge commit (`>= 2` parents).

## Development Server

A Vite development server is **already running** on `$PORT` (default 8443). You don't need to start it manually.

- Preview URL: The user can access the running app through the preview panel
- Hot reload: Changes to source files are reflected immediately

## Project Structure

This is the canonical project structure. Start with task-relevant files below. Only follow imports or inspect other files when required, when a documented path is missing, or when the repository contradicts this guide.

- `src/main.tsx` - React entrypoint; imports `src/index.css` and mounts `src/App.tsx` into the `#root` element
- `src/App.tsx` - Primary application component and the usual starting point for UI work
- `src/index.css` - Global CSS entrypoint and Tailwind CSS v4 import
- `index.html` - Vite HTML shell containing the `#root` element and loading `src/main.tsx`
- `package.json` - Project dependencies and the Vite build, development, preview, and formatting scripts
- `vite.config.ts` - Vite configuration with React, Tailwind CSS v4, and Figma Make plugins plus the `@` alias for `src`
- `.mise.toml` - Toolchain versions for Node.js and pnpm

## Dependencies

- Runtime: React 19 and React DOM 19
- Styling: Tailwind CSS v4 with the `@tailwindcss/vite` plugin
- Build tooling: Vite 8, TypeScript 5.7, and `@vitejs/plugin-react`
- Formatting: oxfmt

## Styling

This project uses **Tailwind CSS v4** through the `@tailwindcss/vite` plugin configured in `vite.config.ts`. `src/index.css` imports Tailwind with `@import 'tailwindcss';`. Use Tailwind utility classes directly in JSX and put global CSS or Tailwind v4 theme customization in `src/index.css`. This scaffold does not need a Tailwind config file or PostCSS config.

`src/main.tsx` imports `src/index.css`, so global font wiring belongs in `src/index.css`. Keep CSS `@import` statements first, then add any `@font-face` rules and font-family defaults there.

Tailwind emits utility classes in `@layer utilities`, and CSS outside any cascade layer overrides every layer regardless of specificity. Put global element styles, such as resets and defaults for `body`, headings, `button`, or `input`, inside `@layer base { ... }` so utility classes on those elements still apply. Tailwind's Preflight already applies `box-sizing: border-box`, removes default margins, and sets `font: inherit` on form controls, so do not repeat those rules.
