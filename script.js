document.addEventListener("DOMContentLoaded", () => {
  // 🔹 배포 / 로컬 중 한 줄만 쓰면 됨
  // const API_BASE = "http://localhost:8080";   // 로컬 테스트용
  const API_BASE = "https://outfit.froz.cloud";   // 배포 서버

  const RECOMMEND_URL = `${API_BASE}/api/outfit/recommend`;

  /* ============================================================
     1. 타이핑 애니메이션
  ============================================================ */
  const typingEl = document.getElementById("typingText");

  function startTyping() {
    const fullText = typingEl.dataset.text;
    let index = 0;

    typingEl.textContent = "";

    function typeChar() {
      if (index <= fullText.length) {
        typingEl.textContent = fullText.slice(0, index);
        index++;
        setTimeout(typeChar, 120);
      } else {
        setTimeout(startTyping, 4000);
      }
    }

    typeChar();
  }

  startTyping();

  /* ============================================================
     2. 랜딩 → 스크롤 이동
  ============================================================ */
  const startBtn = document.getElementById("startBtn");
  const appSection = document.getElementById("appSection");

  startBtn.addEventListener("click", () => {
    appSection.scrollIntoView({ behavior: "smooth" });
  });

  /* ============================================================
     3. 업로드 + 미리보기
  ============================================================ */
  const fakeUploadBtn = document.getElementById("fakeUploadBtn");
  const imageInput = document.getElementById("imageInput");
  const fileNameText = document.getElementById("fileName");
  const previewWrapper = document.getElementById("previewWrapper");
  const previewImage = document.getElementById("previewImage");

  const recommendBtn = document.getElementById("recommendBtn");
  const resultBox = document.getElementById("result");
  const itemsEl = document.getElementById("items");
  const descEl = document.getElementById("description");
  const errorTextEl = document.getElementById("errorText");

  const loadingOverlay = document.getElementById("loadingOverlay");

  let selectedFile = null;

  function toggleLoading(show) {
    loadingOverlay.classList[show ? "remove" : "add"]("hidden");
  }

  fakeUploadBtn.addEventListener("click", () => imageInput.click());

  imageInput.addEventListener("change", (e) => {
    const file = e.target.files[0];

    if (!file) {
      selectedFile = null;
      fileNameText.textContent = "선택된 파일 없음";
      previewWrapper.classList.add("hidden");
      recommendBtn.disabled = true;
      return;
    }

    // 20MB 제한
    if (file.size > 20 * 1024 * 1024) {
      alert("파일 크기는 20MB 이하여야 합니다.");
      imageInput.value = "";
      selectedFile = null;
      fileNameText.textContent = "선택된 파일 없음";
      previewWrapper.classList.add("hidden");
      recommendBtn.disabled = true;
      return;
    }

    selectedFile = file;
    fileNameText.textContent = file.name;
    recommendBtn.disabled = false;

    const url = URL.createObjectURL(file);
    previewImage.src = url;
    previewWrapper.classList.remove("hidden");
  });

  /* ============================================================
     4. 추천 API 호출
  ============================================================ */
  recommendBtn.addEventListener("click", async () => {
    if (!selectedFile) return;

    errorTextEl.classList.add("hidden");
    errorTextEl.textContent = "";
    resultBox.classList.add("hidden");
    recommendBtn.disabled = true;
    toggleLoading(true);

    const formData = new FormData();
    formData.append("image", selectedFile); // Swagger: image * string($binary)

    try {
      const response = await fetch(RECOMMEND_URL, {
        method: "POST",
        body: formData,
        headers: {
          Accept: "application/json",
        },
      });

      if (!response.ok) {
        const errorBody = await response.text();
        console.error("API ERROR STATUS:", response.status);
        console.error("API ERROR BODY:", errorBody);
        throw new Error("API 요청 실패");
      }

      const data = await response.json();
      renderResult(data);
    } catch (err) {
      console.error(err);
      errorTextEl.textContent = "추천 생성 중 오류가 발생했습니다.";
      errorTextEl.classList.remove("hidden");
    } finally {
      toggleLoading(false);
      recommendBtn.disabled = false;
    }
  });

  /* ============================================================
     5. 응답 렌더링
  ============================================================ */

  function formatDescription(text) {
    if (!text) return "설명이 없습니다.";
    const trimmed = String(text).trim();
    const paragraphs = trimmed.split(/\n\s*\n/);

    const html = paragraphs
      .map((p) => {
        const safe = p
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        return `<p class="desc-paragraph">${safe.replace(/\n+/g, "<br />")}</p>`;
      })
      .join("");

    return html;
  }

  function renderResult(data) {
  // 1) 설명
  descEl.innerHTML = formatDescription(data.description);

  // 2) 생성된 이미지
  const outfitUrl = data.outfitImageUrl || data.base64Image || null;
  if (outfitUrl) {
    if (outfitUrl.startsWith("data:image")) {
      previewImage.src = outfitUrl;
    } else {
      previewImage.src = `data:image/png;base64,${outfitUrl}`;
    }
    previewWrapper.classList.remove("hidden");
  }

  // 3) 상품 리스트 (중복 제거)
  itemsEl.innerHTML = "";

  if (Array.isArray(data.products) && data.products.length > 0) {
    const seen = new Set(); // 중복 체크용

    data.products.forEach((item) => {
      const imageUrl = item.imageUrl || item.productImageUrl || "";
      const link = item.link || item.productUrl || "";
      const title = item.title || "";
      const snippet = item.snippet || item.price || "";

      // 🔹 중복 판단 기준: link + title 조합
      const key = `${link}||${title}`;

      if (!key.trim()) {
        // 링크/제목 둘 다 없으면 일단 통과시켜도 되지만,
        // 원하면 여기서 return 해서 버릴 수도 있음
      } else if (seen.has(key)) {
        // 이미 같은 상품이 렌더링 됐으면 스킵
        return;
      } else {
        seen.add(key);
      }

      const card = document.createElement("div");
      card.className = "item-card";

      card.innerHTML = `
        <img src="${imageUrl}" />
        <div class="item-info">
          <p class="item-name">${title}</p>
          <p class="item-snippet">${snippet}</p>
          <a href="${link || "#"}" target="_blank" rel="noopener noreferrer">상품 보러가기</a>
        </div>
      `;

      itemsEl.appendChild(card);
    });

    // 혹시 중복 제거하고 하나도 안 남은 경우
    if (!itemsEl.hasChildNodes()) {
      itemsEl.innerHTML = `<p>추천 상품이 없습니다.</p>`;
    }
  } else {
    itemsEl.innerHTML = `<p>추천 상품이 없습니다.</p>`;
  }

  resultBox.classList.remove("hidden");
}
});