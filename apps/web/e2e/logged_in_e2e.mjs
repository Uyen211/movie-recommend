import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const OUT_DIR = path.join(ROOT, "docs", "testing", "e2e-screenshots");
fs.mkdirSync(OUT_DIR, { recursive: true });

// Load local .env safely (NEVER print any secret)
const envText = fs.readFileSync(path.join(ROOT, ".env"), "utf-8");
const env = {};
for (const line of envText.split(/\r?\n/)) {
  const m = line.trim().match(/^([A-Z0-9_]+)=(.+)$/);
  if (m) env[m[1]] = m[2].trim();
}

const SUPABASE_URL = env.SUPABASE_URL;
const SUPABASE_SECRET_KEY = env.SUPABASE_SECRET_KEY;
const WEB_URL = "http://127.0.0.1:3001";

async function adminReq(endpoint, method, body) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/admin${endpoint}`, {
    method,
    headers: {
      apikey: SUPABASE_SECRET_KEY,
      Authorization: `Bearer ${SUPABASE_SECRET_KEY}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

async function run() {
  const email = `e2e-${Date.now()}@cinecanvas.local`;
  const password = `Pass!${Date.now()}Aa`;
  let userId = null;
  const consoleErrors = [];
  const failedRequests = [];

  try {
    // 1. Create confirmed E2E user via Supabase Admin API
    const created = await adminReq("/users", "POST", {
      email,
      password,
      email_confirm: true,
    });
    if (created.status >= 300 || !created.data?.id) {
      throw new Error(`Cannot create E2E user: status=${created.status}`);
    }
    userId = created.data.id;

    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("response", (res) => {
      if (res.status() >= 400 && !res.url().includes("favicon")) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    // 2. Open app & Sign In
    await page.goto(WEB_URL, { waitUntil: "networkidle" });
    await page.fill('input[type="email"]', email);
    await page.fill('input[type="password"]', password);
    await page.click('button[type="submit"]');
    await page.waitForSelector('button:has-text("+ Thêm phim")', { timeout: 15000 });

    // 3. Bulk Paste 3 real movies (Chungking Express, In the Mood for Love, Past Lives)
    await page.click('button:has-text("+ Thêm phim")');
    await page.click('button[role="tab"]:has-text("Dán danh sách")');
    await page.fill(
      "textarea",
      "Chungking Express (1994)\nIn the Mood for Love (2000)\nPast Lives (2023)"
    );
    await page.click('button:has-text("Lưu hàng loạt ngay")');
    const statusEl = await page.waitForSelector('div[role="status"]:has-text("Đã lưu")', { timeout: 25000 });
    console.log("Import status:", await statusEl.textContent());
    await page.click('button[aria-label="Đóng hộp thêm phim"]');

    // Wait for automatic background Auto-Organize (WITHOUT clicking the manual button — proves Audit #7!)
    await page.waitForSelector(".poster-card", { timeout: 15000 });
    await page.waitForTimeout(3000);
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(".poster-card", { timeout: 15000 });

    // HCI Check: Fixed sidebar MUST remain pinned at top <= 20px even after scrolling down
    await page.evaluate(() => window.scrollTo(0, 1200));
    await page.waitForTimeout(250);
    const sidebarTopAfterScroll = await page.evaluate(() => {
      const el = document.querySelector(".floating-sidebar");
      return el ? el.getBoundingClientRect().top : -999;
    });
    if (sidebarTopAfterScroll < 0 || sidebarTopAfterScroll > 24) {
      throw new Error(`Sidebar HCI check failed: top=${sidebarTopAfterScroll} after scroll`);
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT_DIR, "01-logged-in-netflix-rails.png"), fullPage: true });

    // 4. Switch to Library Canvas, create manual folder, re-run Auto-Organize & reload -> verify manual folder persists!
    await page.click('button[aria-label="Bản đồ Canvas"]');
    await page.waitForSelector(".react-flow", { timeout: 10000 });
    await page.fill('input[placeholder="Tên thư mục thủ công..."]', "Góc Đêm Mưa Của Mình");
    await page.click('button:has-text("+ Thư mục")');
    await page.waitForSelector('.react-flow span:has-text("Góc Đêm Mưa Của Mình")', { timeout: 10000 });
    await page.click('button:has-text("Tự động sắp xếp")');
    await page.waitForTimeout(2500);
    await page.reload({ waitUntil: "networkidle" });
    await page.click('button[aria-label="Bản đồ Canvas"]');
    await page.waitForSelector('.react-flow span:has-text("Góc Đêm Mưa Của Mình")', { timeout: 10000 });
    await page.screenshot({ path: path.join(OUT_DIR, "02-logged-in-library-canvas.png") });

    // 5. Open Movie Detail Canvas -> write diary directly on canvas -> add scene block via floating dock -> inline edit block -> verify scene search!
    await page.click('button:has-text("Mở phim")');
    await page.waitForSelector('button:has-text("Lưu nhật ký & Link")', { timeout: 10000 });
    await page.fill(
      'textarea[aria-label="Nhật ký cảm nhận phim"]',
      "Đoạn cuối làm mình nhớ đến In the Mood for Love. Không thích kết buồn."
    );
    await page.click('button:has-text("Lưu nhật ký & Link")');
    await page.waitForTimeout(1500);

    // Open Floating Dock composer for Scene card
    await page.click('button:has-text("Phân cảnh")');
    await page.fill('input[placeholder*="Nội dung phân cảnh"]', "Cảnh hai người đi bộ trên cầu gỗ lúc hoàng hôn.");
    await page.click('button:has-text("+ Thêm thẻ Canvas")');
    await page.waitForSelector('button:has-text("Sửa")', { timeout: 10000 });
    await page.click('button:has-text("Sửa")');
    await page.waitForSelector('textarea[aria-label="Sửa nội dung thẻ"]', { timeout: 5000 });
    await page.fill('textarea[aria-label="Sửa nội dung thẻ"]', "Cảnh hoàng hôn trên cầu gỗ rất đẹp và hoài niệm.");
    await page.click('button:has-text("Lưu")');
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(OUT_DIR, "03-logged-in-movie-detail-canvas.png") });

    // Return to library Rail mode & verify scene-content search ("hoang hon" without diacritics!)
    await page.click('button:has-text("← Quay lại Thư viện")');
    await page.click('button[aria-label="Thư viện"]');
    await page.fill('input[aria-label="Tìm phim trong thư viện"]', "hoang hon");
    await page.waitForSelector(".poster-card", { timeout: 5000 });
    await page.fill('input[aria-label="Tìm phim trong thư viện"]', "");

    // 6. Switch to "Tối nay xem gì?" and run recommendation
    await page.click('button[aria-label="Tối nay xem gì?"]');
    await page.waitForSelector('button:has-text("Gợi ý cho tối nay")', { timeout: 10000 });
    await page.fill('input[placeholder*="trinh thám"]', "tình cảm nhẹ nhàng hoài niệm, tránh kết buồn");
    await page.click('button:has-text("Gợi ý cho tối nay")');
    await page.waitForSelector('a:has-text("Tìm nguồn xem")', { timeout: 55000 });
    await page.screenshot({ path: path.join(OUT_DIR, "04-logged-in-recommend-tonight.png"), fullPage: true });

    await browser.close();

    console.log(
      JSON.stringify(
        {
          verdict: consoleErrors.length === 0 && failedRequests.length === 0 ? "PASS" : "FAIL",
          consoleErrors,
          failedRequests,
          screenshots: [
            "01-logged-in-netflix-rails.png",
            "02-logged-in-library-canvas.png",
            "03-logged-in-movie-detail-canvas.png",
            "04-logged-in-recommend-tonight.png",
          ],
        },
        null,
        2
      )
    );
    if (consoleErrors.length > 0 || failedRequests.length > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (userId) {
      await adminReq(`/users/${userId}`, "DELETE").catch(() => {});
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
