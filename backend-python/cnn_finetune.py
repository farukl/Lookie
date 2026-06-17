import tensorflow as tf
from tensorflow.keras.applications import ResNet50
from tensorflow.keras.layers import Dense, GlobalAveragePooling2D
from tensorflow.keras.models import Model
from tensorflow.keras.preprocessing.image import ImageDataGenerator
import numpy as np
from tensorflow.keras.preprocessing import image
from numpy.linalg import norm
import os

#  Pre-trained ResNet50 modelini imagenet ağırlıklarıyla yükle (üst katmanlar olmadan)
base_model = ResNet50(
    weights="imagenet",
    include_top=False,          # Klasifikasyon katmanlarını kaldırmak için
    input_shape=(224, 224, 3)   # Girdi boyutu sabit 224x224
)

# Transfer learning için alt katmanları dondur, sadece son birkaç katmanı eğitilebilir yap
for layer in base_model.layers[:-10]:   # Son 10 katman hariç hepsini dondur
    layer.trainable = False
for layer in base_model.layers[-10:]:   # Son 10 katmanı aç (fine-tuning için)
    layer.trainable = True

# Modelin üzerine kendi sınıflandırma katmanlarımızı ekle
x = base_model.output
x = GlobalAveragePooling2D()(x)        # Feature haritasını vektöre çevir
x = Dense(128, activation="relu")(x)   # Ek bir yoğun katman (özellik zenginleştirme)
output = Dense(4, activation="softmax")(x)  # 4 sınıflı kıyafet dataseti için çıktı katmanı

# Tam modeli oluştur
model = Model(inputs=base_model.input, outputs=output)

#  Modeli derle (düşük öğrenme oranı fine-tuning için önemli)
model.compile(
    optimizer=tf.keras.optimizers.Adam(learning_rate=1e-4),
    loss="categorical_crossentropy",
    metrics=["accuracy"]
)

# Veri artırımı (augmentation) ve normalizasyon için ImageDataGenerator tanımla
datagen = ImageDataGenerator(
    rescale=1./255,             # Piksel değerlerini 0-1 aralığına getir
    rotation_range=20,          # Rastgele döndürme
    width_shift_range=0.1,      # Yatay kaydırma
    height_shift_range=0.1,     # Dikey kaydırma
    horizontal_flip=True        # Yatay aynalama
)

# Eğitim ve doğrulama veri akışlarını klasör yapısına göre otomatik oluştur
train_gen = datagen.flow_from_directory(
    "dataset/train",            # Eğitim klasörü (alt klasörler = sınıf isimleri)
    target_size=(224, 224),
    batch_size=8,
    class_mode="categorical"
)

val_gen = datagen.flow_from_directory(
    "dataset/val",              # Doğrulama klasörü
    target_size=(224, 224),
    batch_size=8,
    class_mode="categorical"
)

#  Modeli eğit (sunum için 5 epoch yeterli, daha fazla da yapılabilir)
history = model.fit(
    train_gen,
    validation_data=val_gen,
    epochs=5
)

print("Eğitim tamamlandı!")
print("Eğitim geçmişi:", history.history)

# Görselden embedding (feature vektörü) çıkaran yardımcı fonksiyon
def get_embedding(model, img_path):
    """
    Verilen görsel yolundan 224x224 boyutuna getirip
    modelin son katmanından önce çıkan feature vektörünü döndürür.
    """
    img = image.load_img(img_path, target_size=(224, 224))
    x = image.img_to_array(img)
    x = np.expand_dims(x, axis=0)      # Batch boyutu ekle
    x = x / 255.0                      # Normalizasyon
    # Burada tam model yerine ara katmana kadar predict yapıyoruz
    # (son sınıflandırma katmanı öncesi 128 boyutlu vektör)
    intermediate_model = Model(inputs=model.input, outputs=model.layers[-2].output)
    features = intermediate_model.predict(x)
    return features.flatten()

# Cosine benzerlik hesaplama fonksiyonu
def cosine_similarity(a, b):
    return np.dot(a, b) / (norm(a) * norm(b))

# Demo ürün görsellerinin embeddinglerini önceden hesapla
demo_folder = "dataset/demo"            # Ürün görsellerinin olduğu klasör
demo_features = {}
for img_file in os.listdir(demo_folder):
    if img_file.lower().endswith(('.png', '.jpg', '.jpeg')):
        path = os.path.join(demo_folder, img_file)
        demo_features[img_file] = get_embedding(model, path)

#  Kullanıcı tarafından yüklenen görselin embeddingini çıkar
user_img = "dataset/demo_user/user2.png"   # Kullanıcı görseli yolu
user_embedding = get_embedding(model, user_img)

#  Tüm demo ürünlerle cosine similarity hesapla
similarities = {}
for img_name, feat in demo_features.items():
    sim = cosine_similarity(user_embedding, feat)
    similarities[img_name] = sim

# Benzerlik skorlarına göre sırala ve yazdır
similar_sorted = sorted(similarities.items(), key=lambda x: x[1], reverse=True)

print("\nEn benzer ürünler (cosine similarity sırasıyla):")
for img, sim in similar_sorted:
    print(f"{img}: {sim:.3f}")
