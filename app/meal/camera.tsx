import React, { useRef, useState, type ChangeEvent } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  TextInput,
  Pressable,
  ScrollView,
  Platform,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Camera, Image as ImageIcon, RotateCcw, Sparkles, AlertCircle } from "lucide-react-native";
import { useMealAnalysis } from "@/hooks/useMealAnalysis";
import { ScanningOverlay } from "@/components/meal/ScanningOverlay";
import { colors, layout } from "@/constants/colors";
import { MealType } from "@/types/meal";
import { showAlert } from "@/utils/alerts";
import { PageBackHeader, ChoiceBar } from "@/components/common/AppUI";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const captureModes = [
  { value: "meal", label: "Plato de comida", accessibilityLabel: "Modo plato de comida" },
  { value: "nutrition_label", label: "Etiqueta nutricional", accessibilityLabel: "Modo etiqueta nutricional" },
] as const;

const mealTypes = [
  { value: "desayuno", label: "Desayuno", accessibilityLabel: "Elegir Desayuno" },
  { value: "almuerzo", label: "Almuerzo", accessibilityLabel: "Elegir Almuerzo" },
  { value: "cena", label: "Once / Cena", accessibilityLabel: "Elegir Once/Cena" },
  { value: "snack", label: "Colación", accessibilityLabel: "Elegir Colación" },
] as const;

export default function CameraScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    suggestedMealType?: MealType;
    mode?: "meal" | "nutrition_label";
  }>();

  const [imageUri, setImageUri] = useState<string | null>(null);
  const [mealType, setMealType] = useState<MealType>(params.suggestedMealType || "almuerzo");
  const [captureMode, setCaptureMode] = useState<"meal" | "nutrition_label">(
    params.mode === "nutrition_label" ? "nutrition_label" : "meal"
  );
  const [note, setNote] = useState("");
  const [showNoteField, setShowNoteField] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const webCamera = useRef<HTMLInputElement>(null);
  const webGallery = useRef<HTMLInputElement>(null);

  const { analyzePhoto, analyzing, stage, error } = useMealAnalysis();
  const busy = readingPhoto || analyzing;

  // Inicia el análisis automático de inmediato al capturar
  const triggerAnalysis = async (uri: string, customNote?: string) => {
    const activeNote = customNote !== undefined ? customNote : note;
    const result = await analyzePhoto(uri, mealType, activeNote.trim() || undefined, {
      mode: captureMode,
    });
    if (result.success) {
      router.replace("/meal/review");
    }
  };

  const acceptPhoto = (uri: string) => {
    setImageUri(uri);
    void triggerAnalysis(uri);
  };

  const handleWebPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const photo = input.files?.[0];
    input.value = "";
    if (!photo) return;

    setReadingPhoto(true);
    const reader = new FileReader();
    reader.onloadend = () => {
      setReadingPhoto(false);
      if (typeof reader.result === "string") {
        acceptPhoto(reader.result);
      } else {
        showAlert("Foto", "No se pudo leer la foto. Intenta elegirla de nuevo.");
      }
    };
    reader.readAsDataURL(photo);
  };

  const takePhoto = async () => {
    if (Platform.OS === "web") {
      webCamera.current?.click();
      return;
    }

    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== "granted") {
        showAlert("Permiso requerido", "Se necesita acceso a la cámara para fotografiar tu comida.");
        return;
      }

      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.85,
      });

      if (!result.canceled && result.assets[0]) {
        acceptPhoto(result.assets[0].uri);
      }
    } catch (err: any) {
      showAlert("Cámara", err?.message || "No se pudo abrir la cámara.");
    }
  };

  const pickFromGallery = async () => {
    if (Platform.OS === "web") {
      webGallery.current?.click();
      return;
    }

    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        showAlert("Permiso requerido", "Se necesita acceso a tu galería para seleccionar fotos.");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.85,
      });

      if (!result.canceled && result.assets[0]) {
        acceptPhoto(result.assets[0].uri);
      }
    } catch (err: any) {
      showAlert("Galería", err?.message || "No se pudo acceder a las fotos.");
    }
  };

  const handleRetry = () => {
    if (imageUri) {
      void triggerAnalysis(imageUri);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={[styles.content, { paddingTop: Math.max(insets.top, 20), paddingBottom: Math.max(insets.bottom, 20) + 20 }]} keyboardShouldPersistTaps="handled">
      {/* Header superior */}
      <PageBackHeader
        title="Registrar con foto"
        backLabel="Volver a añadir alimentos"
        disabled={busy}
        onBack={() => router.canGoBack() ? router.back() : router.replace("/(tabs)/record")}
      />

      <ChoiceBar options={captureModes} value={captureMode} onChange={setCaptureMode} label="Tipo de foto" disabled={busy} style={styles.modeChoice} />
      <ChoiceBar options={mealTypes} value={mealType} onChange={setMealType} label="Momento de la comida" disabled={busy} style={styles.mealChoice} />

      {imageUri ? (
        <View style={styles.photoContainer}>
          <View style={styles.imageFrame}>
            <Image source={{ uri: imageUri }} style={styles.previewImage} />

            {/* Capa animada de escaneo HUD durante el análisis */}
            {analyzing && <ScanningOverlay stage={stage} />}
          </View>

          {/* Opciones cuando la foto ya fue tomada */}
          {!analyzing && (
            <View style={styles.postCaptureActions}>
              <TouchableOpacity
                style={styles.retakeBtn}
                onPress={() => {
                  setImageUri(null);
                }}
                activeOpacity={0.8}
              >
                <RotateCcw size={16} color={colors.textSecondary} />
                <Text style={styles.retakeBtnText}>Tomar otra foto</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.reanalyzeBtn}
                onPress={handleRetry}
                activeOpacity={0.85}
              >
                <Sparkles size={16} color="#FFFFFF" />
                <Text style={styles.reanalyzeBtnText}>Analizar de nuevo</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Campo opcional de aclaración */}
          {!analyzing && (
            <View style={styles.noteContainer}>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{ expanded: showNoteField }}
                aria-expanded={showNoteField}
                onPress={() => setShowNoteField((visible) => !visible)}
                style={styles.toggleNoteBtn}
              >
                <Text style={styles.toggleNoteText}>
                  {showNoteField ? "Ocultar nota" : "Añadir nota opcional"}
                </Text>
              </TouchableOpacity>

              {showNoteField && (
                <View style={styles.noteInputWrap}>
                  <TextInput
                    style={styles.noteInput}
                    placeholder="Ej: Es pechuga a la plancha sin aceite y arroz integral"
                    placeholderTextColor={colors.textMuted}
                    value={note}
                    onChangeText={setNote}
                    maxLength={200}
                    onSubmitEditing={() => triggerAnalysis(imageUri, note)}
                    returnKeyType="go"
                  />
                  <TouchableOpacity
                    style={styles.applyNoteBtn}
                    onPress={() => triggerAnalysis(imageUri, note)}
                  >
                    <Text style={styles.applyNoteBtnText}>Aplicar</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}

          {/* Error si ocurre durante el escaneo */}
          {error && !analyzing && (
            <View style={styles.errorBox}>
              <View style={styles.errorHeader}>
                <AlertCircle size={18} color={colors.danger} />
                <Text style={styles.errorTitle}>No pudimos analizar la foto</Text>
              </View>
              <Text style={styles.errorText}>{error}</Text>

              <TouchableOpacity
                style={styles.errorRetryBtn}
                onPress={handleRetry}
                activeOpacity={0.8}
              >
                <Text style={styles.errorRetryBtnText}>Reintentar con esta foto</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : (
        /* Pantalla inicial de bienvenida a la cámara */
        <View style={styles.welcomeCard}>
          <View style={styles.cameraIconBadge}>
            <Camera size={28} color={colors.primaryDark} />
          </View>

          <Text accessibilityRole="header" style={styles.welcomeTitle}>
            {captureMode === "meal" ? "Fotografía tu plato" : "Fotografía la tabla nutricional"}
          </Text>
          <Text style={styles.welcomeDesc}>
            {captureMode === "meal"
              ? "Encuadra el plato completo con buena luz. Podrás corregir las porciones antes de guardar."
              : "Procura que se lean los valores, las unidades y el tamaño de la porción."}
          </Text>

          <View style={styles.captureButtonsCol}>
            {Platform.OS === "web" && (
              <>
                <input ref={webCamera} type="file" accept="image/*" capture="environment" hidden onChange={handleWebPhoto} />
                <input ref={webGallery} type="file" accept="image/*" hidden onChange={handleWebPhoto} />
              </>
            )}
            <TouchableOpacity
              style={styles.mainCameraBtn}
              onPress={takePhoto}
              accessibilityRole="button"
              accessibilityLabel="Tomar foto"
              disabled={busy}
              activeOpacity={0.85}
            >
              <Camera size={22} color="#FFFFFF" strokeWidth={2.4} />
              <Text style={styles.mainCameraBtnText}>Tomar foto</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.galleryBtn}
              onPress={pickFromGallery}
              accessibilityRole="button"
              accessibilityLabel="Elegir de la galería"
              disabled={busy}
              activeOpacity={0.8}
            >
              <ImageIcon size={20} color={colors.text} />
              <Text style={styles.galleryBtnText}>Elegir de la galería</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.preNoteContainer}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: showNoteField }}
              aria-expanded={showNoteField}
              onPress={() => setShowNoteField((visible) => !visible)}
              style={styles.toggleNoteBtn}
            >
              <Text style={styles.toggleNoteText}>{showNoteField ? "Ocultar nota" : "Añadir nota opcional"}</Text>
            </Pressable>
            {showNoteField && (
              <TextInput
                accessibilityLabel="Nota para la foto"
                style={styles.preNoteInput}
                placeholder="Ej. Ensalada sin aderezo"
                placeholderTextColor={colors.textMuted}
                value={note}
                onChangeText={setNote}
                maxLength={200}
              />
            )}
          </View>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    ...layout.narrowPage,
    paddingTop: Platform.OS === "ios" ? 54 : 36,
    paddingBottom: 40,
  },
  modeChoice: { marginBottom: 10 },
  mealChoice: { marginBottom: 16 },
  welcomeCard: {
    backgroundColor: colors.card,
    borderRadius: 24,
    padding: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  cameraIconBadge: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 18,
  },
  welcomeTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: colors.text,
    marginBottom: 10,
    letterSpacing: -0.4,
  },
  welcomeDesc: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: "center",
    lineHeight: 21,
    marginBottom: 18,
    paddingHorizontal: 8,
  },
  captureButtonsCol: {
    width: "100%",
    gap: 12,
  },
  mainCameraBtn: {
    flexDirection: "row",
    backgroundColor: colors.forest,
    paddingVertical: 16,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
  },
  mainCameraBtnText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  galleryBtn: {
    flexDirection: "row",
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.cardBorder,
    paddingVertical: 15,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
  },
  galleryBtnText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  preNoteContainer: {
    width: "100%",
    marginTop: 12,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
  },
  preNoteInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  photoContainer: {
    width: "100%",
  },
  imageFrame: {
    width: "100%",
    height: 320,
    borderRadius: 24,
    overflow: "hidden",
    position: "relative",
    backgroundColor: "#000000",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 14,
    elevation: 6,
  },
  previewImage: {
    width: "100%",
    height: "100%",
    resizeMode: "cover",
  },
  postCaptureActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 14,
  },
  retakeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.card,
    paddingVertical: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.cardBorder,
  },
  retakeBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.textSecondary,
  },
  reanalyzeBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.primary,
    paddingVertical: 13,
    borderRadius: 14,
  },
  reanalyzeBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  noteContainer: {
    marginTop: 14,
  },
  toggleNoteBtn: {
    alignSelf: "center",
    minHeight: 44,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  toggleNoteText: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.primaryDark,
  },
  noteInputWrap: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  noteInput: {
    flex: 1,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  applyNoteBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    justifyContent: "center",
    borderRadius: 12,
  },
  applyNoteBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
  errorBox: {
    backgroundColor: colors.dangerLight,
    padding: 16,
    borderRadius: 16,
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 4,
  },
  errorTitle: {
    color: colors.danger,
    fontSize: 14,
    fontWeight: "800",
  },
  errorText: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12,
  },
  errorRetryBtn: {
    backgroundColor: colors.danger,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: "center",
  },
  errorRetryBtnText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
});
