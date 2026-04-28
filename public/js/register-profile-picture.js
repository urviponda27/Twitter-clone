const profileInput = document.getElementById("profilePicture");
const previewImage = document.getElementById("previewImage");
const uploadContent = document.getElementById("uploadContent");
const nextBtn = document.getElementById("nextBtn");

profileInput.addEventListener("change", function () {
  const file = profileInput.files[0];

  if (!file) {
    previewImage.style.display = "none";
    uploadContent.style.display = "block";
    nextBtn.disabled = true;
    return;
  }

  const imageUrl = URL.createObjectURL(file);

  previewImage.src = imageUrl;
  previewImage.style.display = "block";
  uploadContent.style.display = "none";
  nextBtn.disabled = false;
});
