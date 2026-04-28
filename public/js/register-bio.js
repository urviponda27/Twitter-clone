const bioInput = document.getElementById("bio");
const bioCount = document.getElementById("bioCount");
const nextBtn = document.getElementById("nextBtn");

bioInput.addEventListener("input", function () {
  const value = bioInput.value.trim();

  bioCount.textContent = bioInput.value.length + " / 160";

  if (value.length > 0) {
    nextBtn.disabled = false;
  } else {
    nextBtn.disabled = true;
  }
});
