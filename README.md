<<<<<<< HEAD
# Sistema ML CSV Profesional

Sistema web para subir archivos `.csv` y generar automáticamente análisis de minería de datos.

## Funciones incluidas

- Dashboard moderno con React
- Subida de CSV con drag & drop
- Selección automática/manual de variable objetivo
- AutoEDA
- Gráficos interactivos con Plotly
- Partición: entrenamiento, validación y prueba
- Explicación de data leakage
- Baseline
- K-Means
- Clustering jerárquico
- Índice Silhouette
- Árbol de decisión
- Random Forest
- SVM
- Red neuronal
- Regresión logística
- XGBoost
- Accuracy
- F1-score
- AUC
- Curva ROC
- Matriz de confusión
- Tabla comparativa de modelos
- Exportar PDF
- Exportar Word
- Descargar notebook `.ipynb`

## Ejecutar backend

```bash
cd backend
pip install -r requirements.txt
python app.py
```

El backend se ejecuta en:

```bash
http://localhost:5000
```

## Ejecutar frontend

En otra terminal:

```bash
cd frontend
npm install
npm run dev
```

Abre la dirección que salga en pantalla, normalmente:

```bash
http://localhost:5173
```

## Uso

1. Sube un archivo CSV.
2. Selecciona la variable objetivo.
3. Presiona `Ejecutar análisis completo`.
4. Revisa el dashboard.
5. Exporta PDF, Word o Notebook.

## Nota importante

Para clasificación, la columna objetivo debe tener clases discretas, por ejemplo:

- responde: Sí / No
- compra: 0 / 1
- clase: A / B / C

Si el CSV solo tiene variables numéricas sin objetivo, se puede usar principalmente la parte de segmentación.
=======
# sistema-ml-mineria-datos
Sistema de minería de datos con Machine Learning, EDA y clustering
>>>>>>> 42d7aa8837b14700affd14f01796724d55ad0a6b
