import torch
import torchvision.models as models
import torchvision.transforms as transforms
from PIL import Image
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity


# 1️⃣ Modeli yükle (feature extractor olarak)
model = models.resnet50(weights=models.ResNet50_Weights.DEFAULT)
model.fc = torch.nn.Identity()   # classification katmanını kaldır
model.eval()


# 2️⃣ Görsel preprocessing
transform = transforms.Compose([
    transforms.Resize((224, 224)),
    transforms.ToTensor(),
    transforms.Normalize(
        mean=[0.485, 0.456, 0.406],
        std=[0.229, 0.224, 0.225]
    )
])


# 3️⃣ Embedding çıkaran fonksiyon
def get_embedding(image_path):
    image = Image.open(image_path).convert("RGB")
    image = transform(image).unsqueeze(0)

    with torch.no_grad():
        embedding = model(image)

    return embedding.numpy().reshape(1, -1)


# 4️⃣ Test görselleri
emb1 = get_embedding("images/test.jpg")   # aynı ürün
emb2 = get_embedding("images/test.jpg")   # aynı ürün
emb3 = get_embedding("images/test3.jpg")     # alakasız


# 5️⃣ Cosine similarity hesapla
sim_same = cosine_similarity(emb1, emb2)[0][0]
sim_diff = cosine_similarity(emb1, emb3)[0][0]


# 6️⃣ Sonuçları yazdır
print(f"Aynı ürün similarity: {sim_same:.4f}")
print(f"Alakasız ürün similarity: {sim_diff:.4f}")
print(f"Embedding shape: {emb1.shape}")
