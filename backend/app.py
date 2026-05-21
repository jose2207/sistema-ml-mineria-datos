from flask import Flask, request, Response
from flask_cors import CORS

import pandas as pd
import numpy as np
import json
import traceback
import io

from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler, OneHotEncoder, LabelEncoder
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.impute import SimpleImputer
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    roc_auc_score, confusion_matrix, roc_curve, silhouette_score,
    average_precision_score
)
from sklearn.dummy import DummyClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.neighbors import KNeighborsClassifier
from sklearn.naive_bayes import GaussianNB
from sklearn.svm import SVC
from sklearn.neural_network import MLPClassifier
from sklearn.cluster import KMeans, AgglomerativeClustering
from scipy.cluster.hierarchy import linkage, dendrogram

# XGBoost y LightGBM opcionales
try:
    from xgboost import XGBClassifier
    XGBOOST_OK = True
except Exception:
    XGBOOST_OK = False

try:
    from lightgbm import LGBMClassifier
    LIGHTGBM_OK = True
except Exception:
    LIGHTGBM_OK = False

app = Flask(__name__)
CORS(app)


# ════════════════════════════════════════════════════════════════
# JSON SEGURO
# ════════════════════════════════════════════════════════════════

def limpiar_json(obj):
    if obj is None:
        return None
    if isinstance(obj, bool):
        return bool(obj)
    if isinstance(obj, dict):
        return {str(k): limpiar_json(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [limpiar_json(v) for v in obj]
    if isinstance(obj, np.ndarray):
        return limpiar_json(obj.tolist())
    if isinstance(obj, np.bool_):
        return bool(obj)
    if isinstance(obj, np.integer):
        return int(obj)
    if isinstance(obj, np.floating):
        if np.isnan(obj) or np.isinf(obj):
            return None
        return float(obj)
    if isinstance(obj, float):
        if np.isnan(obj) or np.isinf(obj):
            return None
        return obj
    if isinstance(obj, int):
        return obj
    try:
        if pd.isna(obj):
            return None
    except (TypeError, ValueError):
        pass
    if not isinstance(obj, str):
        return str(obj)
    return obj


def json_response(data, status=200):
    payload = limpiar_json(data)
    text = json.dumps(payload, ensure_ascii=False, allow_nan=False)
    return Response(text, status=status, mimetype="application/json")


def safe_float(x):
    try:
        val = float(x)
        if np.isnan(val) or np.isinf(val):
            return None
        return val
    except Exception:
        return None


def safe_int(x):
    try:
        return int(x)
    except Exception:
        return None


# ════════════════════════════════════════════════════════════════
# LECTURA UNIVERSAL DE CSV
# ════════════════════════════════════════════════════════════════

def leer_csv_universal(file):
    file.seek(0)
    raw_bytes = file.read()

    encodings_detectados = []
    try:
        import chardet
        resultado = chardet.detect(raw_bytes)
        enc_detectado = resultado.get("encoding")
        if enc_detectado and enc_detectado.lower() not in ["utf-8", "utf-8-sig", "latin-1", "cp1252"]:
            encodings_detectados = [enc_detectado]
    except ImportError:
        pass

    encodings_a_probar = encodings_detectados + [
        "utf-8-sig", "utf-8", "latin-1", "cp1252", "iso-8859-1", "iso-8859-15"
    ]
    separadores_a_probar = [None, ",", ";", "\t", "|", ":", " "]

    mejor_df = None
    mejor_columnas = 0
    mejor_filas = 0

    for encoding in encodings_a_probar:
        for sep in separadores_a_probar:
            try:
                kwargs = {"encoding": encoding}
                if sep is None:
                    kwargs["sep"] = None
                    kwargs["engine"] = "python"
                else:
                    kwargs["sep"] = sep

                df = pd.read_csv(io.BytesIO(raw_bytes), **kwargs)
                df.columns = [
                    str(c).strip().replace("\ufeff", "").replace("\r", "").replace("\n", "")
                    for c in df.columns
                ]
                df = df.dropna(how="all")
                df = df.dropna(axis=1, how="all")

                if df.empty or df.shape[1] == 0:
                    continue

                score = df.shape[1] * 10000 + df.shape[0]
                mejor_score_actual = mejor_columnas * 10000 + mejor_filas

                if score > mejor_score_actual:
                    mejor_df = df
                    mejor_columnas = df.shape[1]
                    mejor_filas = df.shape[0]

                if df.shape[1] > 1 and df.shape[0] > 0:
                    return df

            except Exception:
                continue

    if mejor_df is not None and not mejor_df.empty:
        return mejor_df

    raise ValueError("No se pudo leer el archivo CSV.")


# ════════════════════════════════════════════════════════════════
# LIMPIEZA Y DETECCIÓN
# ════════════════════════════════════════════════════════════════

def convertir_columnas_inteligente(df):
    df = df.copy()
    for col in df.columns:
        if df[col].dtype == "object":
            serie = df[col].astype(str).str.strip()
            serie_limpia = (
                serie
                .str.replace(",", ".", regex=False)
                .str.replace("%", "", regex=False)
                .str.replace("$", "", regex=False)
                .str.replace("S/", "", regex=False)
                .str.replace("€", "", regex=False)
                .str.replace(" ", "", regex=False)
                .str.replace("\xa0", "", regex=False)
            )
            convertida = pd.to_numeric(serie_limpia, errors="coerce")
            if convertida.notna().mean() >= 0.75:
                df[col] = convertida
            else:
                try:
                    fechas = pd.to_datetime(serie, errors="coerce", dayfirst=True)
                    if fechas.notna().mean() >= 0.75:
                        df[col + "_year"] = fechas.dt.year
                        df[col + "_month"] = fechas.dt.month
                        df[col + "_day"] = fechas.dt.day
                        df = df.drop(columns=[col])
                except Exception:
                    pass
    return df


def limpiar_dataframe(df):
    df = df.copy()
    df.columns = [
        str(c).strip().replace("\ufeff", "").replace("\r", "").replace("\n", "")
        for c in df.columns
    ]
    df = df.replace([np.inf, -np.inf], np.nan)
    df = df.dropna(axis=1, how="all")
    df = df.dropna(axis=0, how="all")
    df = df.loc[:, ~df.columns.duplicated()]
    df = convertir_columnas_inteligente(df)
    df = df.replace([np.inf, -np.inf], np.nan)
    return df


def detectar_columnas(df):
    numericas = df.select_dtypes(
        include=["int64", "float64", "int32", "float32", "int16", "float16", "int8"]
    ).columns.tolist()
    categoricas = df.select_dtypes(
        include=["object", "category", "bool"]
    ).columns.tolist()
    return numericas, categoricas


def detectar_targets(df):
    posibles = []
    palabras_target = [
        "target", "class", "clase", "label", "respuesta", "response",
        "churn", "exited", "estado", "resultado", "compra", "purchase",
        "default", "riesgo", "category", "categoria", "salida",
        "abandono", "decision", "decisión", "y", "output",
        "diagnostico", "diagnóstico", "enfermedad", "survived",
        "fraude", "fraud", "spam", "tipo", "type", "grupo", "group"
    ]
    palabras_no_target = [
        "id", "codigo", "código", "code", "name", "nombre",
        "fecha", "date", "phone", "telefono", "teléfono",
        "email", "correo", "address", "direccion", "dirección",
        "url", "link", "uuid", "guid", "timestamp", "created_at", "updated_at"
    ]
    for col in df.columns:
        serie = df[col].dropna()
        if len(serie) == 0:
            continue
        nombre = col.lower().strip()
        if any(p == nombre or p in nombre for p in palabras_no_target):
            continue
        unicos = serie.nunique()
        ratio_unicos = unicos / len(serie)
        if 2 <= unicos <= 20 and ratio_unicos < 0.5:
            posibles.append({
                "columna": col,
                "valores_unicos": int(unicos),
                "motivo": "Tiene pocos valores únicos, puede ser variable objetivo."
            })
        for palabra in palabras_target:
            if (palabra == nombre or palabra in nombre) and unicos >= 2:
                posibles.append({
                    "columna": col,
                    "valores_unicos": int(unicos),
                    "motivo": "El nombre parece una variable objetivo."
                })
    limpio = []
    vistos = set()
    for item in posibles:
        if item["columna"] not in vistos:
            limpio.append(item)
            vistos.add(item["columna"])
    return sorted(limpio, key=lambda x: x["valores_unicos"])


# ════════════════════════════════════════════════════════════════
# EDA
# ════════════════════════════════════════════════════════════════

def resumen_numerico(df, numericas):
    resumen = {}
    for col in numericas:
        serie = df[col].dropna().replace([np.inf, -np.inf], np.nan).dropna()
        if len(serie) == 0:
            continue
        resumen[col] = {
            "media": safe_float(serie.mean()),
            "mediana": safe_float(serie.median()),
            "minimo": safe_float(serie.min()),
            "maximo": safe_float(serie.max()),
            "desviacion": safe_float(serie.std()),
            "asimetria": safe_float(serie.skew()),
        }
    return resumen


def resumen_categorico(df, categoricas):
    resumen = {}
    for col in categoricas:
        serie = df[col].fillna("NULO").astype(str)
        conteo = serie.value_counts().head(10)
        moda = None
        try:
            moda_val = df[col].mode(dropna=True)
            if not moda_val.empty:
                moda = str(moda_val.iloc[0])
        except Exception:
            pass
        resumen[col] = {
            "valores_unicos": int(df[col].nunique(dropna=True)),
            "moda": moda,
            "frecuencias": {str(k): int(v) for k, v in conteo.to_dict().items()}
        }
    return resumen


def detectar_outliers_iqr(df, numericas):
    outliers = {}
    for col in numericas:
        serie = df[col].dropna().replace([np.inf, -np.inf], np.nan).dropna()
        if len(serie) < 4:
            continue
        try:
            q1 = serie.quantile(0.25)
            q3 = serie.quantile(0.75)
            iqr = q3 - q1
            if iqr == 0:
                continue
            limite_inf = q1 - 1.5 * iqr
            limite_sup = q3 + 1.5 * iqr
            cantidad = int(((serie < limite_inf) | (serie > limite_sup)).sum())
            outliers[col] = {
                "cantidad": cantidad,
                "porcentaje": round((cantidad / len(df)) * 100, 2),
                "limite_inferior": safe_float(limite_inf),
                "limite_superior": safe_float(limite_sup),
            }
        except Exception:
            continue
    return outliers


def matriz_correlacion(df, numericas):
    if len(numericas) < 2:
        return {}
    try:
        df_corr = df[numericas].replace([np.inf, -np.inf], np.nan)
        corr = df_corr.corr(numeric_only=True).round(3)
        resultado = {}
        for col in corr.columns:
            resultado[col] = {}
            for row in corr.index:
                resultado[col][row] = safe_float(corr.loc[row, col])
        return resultado
    except Exception:
        return {}


def detectar_correlaciones_altas(correlacion):
    altas = []
    columnas = list(correlacion.keys())
    for i in range(len(columnas)):
        for j in range(i + 1, len(columnas)):
            col1, col2 = columnas[i], columnas[j]
            valor = correlacion.get(col1, {}).get(col2)
            if valor is not None and abs(valor) >= 0.7:
                altas.append({
                    "variable_1": col1,
                    "variable_2": col2,
                    "correlacion": valor,
                    "interpretacion": "Relación fuerte entre estas variables."
                })
    return altas


def generar_histogramas(df, numericas):
    histogramas = {}
    for col in numericas[:10]:
        serie = df[col].dropna().replace([np.inf, -np.inf], np.nan).dropna()
        if len(serie) < 2:
            continue
        try:
            counts, bins = np.histogram(serie, bins=12)
            histogramas[col] = {
                "bins": [safe_float(x) for x in bins.tolist()],
                "counts": [int(x) for x in counts.tolist()]
            }
        except Exception:
            pass
    return histogramas


def generar_barras(df, categoricas):
    barras = {}
    for col in categoricas[:10]:
        try:
            serie = df[col].fillna("NULO").astype(str)
            conteo = serie.value_counts().head(10)
            barras[col] = {
                "labels": [str(x) for x in conteo.index.tolist()],
                "values": [int(x) for x in conteo.values.tolist()]
            }
        except Exception:
            continue
    return barras


def interpretar_eda(resumen_num, resumen_cat, outliers, correlaciones_altas):
    interpretaciones = []
    for col, stats in resumen_num.items():
        asimetria = stats.get("asimetria")
        media = stats.get("media")
        mediana = stats.get("mediana")
        if asimetria is not None:
            if asimetria > 1:
                interpretaciones.append(f"'{col}' presenta asimetría positiva (sesgo a la derecha).")
            elif asimetria < -1:
                interpretaciones.append(f"'{col}' presenta asimetría negativa (sesgo a la izquierda).")
        if media is not None and mediana is not None and media != 0:
            if abs(media - mediana) > 0.2 * abs(media):
                interpretaciones.append(f"En '{col}', la media y mediana difieren. Posibles valores extremos.")
    for col, info in outliers.items():
        if info["cantidad"] > 0:
            interpretaciones.append(
                f"Se detectaron {info['cantidad']} outliers en '{col}' ({info['porcentaje']}%)."
            )
    for col, info in resumen_cat.items():
        if info["valores_unicos"] <= 2:
            interpretaciones.append(f"'{col}' es binaria — puede ser útil como variable objetivo.")
        elif info["valores_unicos"] > 20:
            interpretaciones.append(f"'{col}' tiene alta cardinalidad. Se aplicará OHE.")
    for item in correlaciones_altas:
        interpretaciones.append(
            f"Correlación fuerte: {item['variable_1']} ↔ {item['variable_2']} = {item['correlacion']}."
        )
    if not correlaciones_altas:
        interpretaciones.append("No se encontraron correlaciones fuertes entre variables numéricas.")
    return interpretaciones[:35]


def autoeda(df):
    numericas, categoricas = detectar_columnas(df)
    resumen_num = resumen_numerico(df, numericas)
    resumen_cat = resumen_categorico(df, categoricas)
    outliers = detectar_outliers_iqr(df, numericas)
    correlacion = matriz_correlacion(df, numericas)
    correlaciones_altas = detectar_correlaciones_altas(correlacion)
    histogramas = generar_histogramas(df, numericas)
    barras = generar_barras(df, categoricas)
    return {
        "resumen_numerico": resumen_num,
        "resumen_categorico": resumen_cat,
        "outliers": outliers,
        "correlacion": correlacion,
        "correlaciones_altas": correlaciones_altas,
        "histogramas": histogramas,
        "barras": barras,
        "interpretaciones_eda": interpretar_eda(resumen_num, resumen_cat, outliers, correlaciones_altas)
    }


# ════════════════════════════════════════════════════════════════
# CLASIFICACIÓN — todos los modelos + OHE obligatorio
# ════════════════════════════════════════════════════════════════

def puede_usar_stratify(y):
    try:
        _, conteos = np.unique(y, return_counts=True)
        return np.min(conteos) >= 2
    except Exception:
        return False


def preparar_xy(df, target):
    """
    Prepara X e y.
    - Las columnas numéricas se imputan + escalan.
    - Las columnas categóricas se imputan + One-Hot Encoding (todas las columnas usadas).
    """
    df_model = df.copy()
    df_model = df_model.drop_duplicates()
    df_model = df_model.dropna(subset=[target])
    df_model = df_model.replace([np.inf, -np.inf], np.nan)

    y_raw = df_model[target]
    X = df_model.drop(columns=[target])

    conversion_target = ""

    if y_raw.dtype == "object" or str(y_raw.dtype) in ["category", "bool"]:
        le = LabelEncoder()
        y = le.fit_transform(y_raw.astype(str))
        clases = le.classes_.tolist()
        conversion_target = (
            f"La variable objetivo '{target}' es categórica y se codificó automáticamente."
        )
    else:
        valores_unicos = pd.Series(y_raw).dropna().nunique()
        if valores_unicos <= 20:
            valores = sorted(pd.Series(y_raw).dropna().unique().tolist())
            mapa = {v: i for i, v in enumerate(valores)}
            y = y_raw.map(mapa).values
            clases = [str(v) for v in valores]
            conversion_target = (
                f"'{target}' es numérica con pocos valores únicos. Se trató como categórica."
            )
        else:
            try:
                y_binned = pd.qcut(y_raw, q=3, labels=["Bajo", "Medio", "Alto"], duplicates="drop")
            except Exception:
                y_binned = pd.cut(y_raw, bins=3, labels=["Bajo", "Medio", "Alto"])
            le = LabelEncoder()
            y = le.fit_transform(y_binned.astype(str))
            clases = le.classes_.tolist()
            conversion_target = (
                f"'{target}' era continua. Se discretizó en Bajo / Medio / Alto."
            )

    # ── Columnas numéricas y categóricas de X ──
    num_cols = X.select_dtypes(
        include=["int64", "float64", "int32", "float32", "int16", "float16", "int8"]
    ).columns.tolist()
    cat_cols = X.select_dtypes(
        include=["object", "category", "bool"]
    ).columns.tolist()

    # Información sobre OHE
    ohe_info = {
        "columnas_numericas": num_cols,
        "columnas_categoricas": cat_cols,
        "columnas_ohe": cat_cols,   # todas las categóricas pasan por OHE
        "total_columnas_entrada": len(num_cols) + len(cat_cols)
    }

    numeric_transformer = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler())
    ])

    categorical_transformer = Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False))
    ])

    transformers = []
    if num_cols:
        transformers.append(("num", numeric_transformer, num_cols))
    if cat_cols:
        transformers.append(("cat", categorical_transformer, cat_cols))

    preprocessor = ColumnTransformer(
        transformers=transformers,
        remainder="drop"
    )

    return X, y, preprocessor, clases, conversion_target, ohe_info


def particionar_datos(X, y):
    if len(y) < 10:
        raise ValueError("El dataset tiene muy pocos registros para clasificación.")
    try:
        X_tr, X_test, y_tr, y_test = train_test_split(
            X, y, test_size=0.15, random_state=42,
            stratify=y if puede_usar_stratify(y) else None
        )
    except ValueError:
        X_tr, X_test, y_tr, y_test = train_test_split(X, y, test_size=0.15, random_state=42)

    try:
        X_train, X_val, y_train, y_val = train_test_split(
            X_tr, y_tr, test_size=0.1765, random_state=42,
            stratify=y_tr if puede_usar_stratify(y_tr) else None
        )
    except ValueError:
        X_train, X_val, y_train, y_val = train_test_split(X_tr, y_tr, test_size=0.1765, random_state=42)

    return X_train, X_val, X_test, y_train, y_val, y_test


def calcular_metricas(y_test, y_pred, y_proba, clases):
    accuracy  = safe_float(accuracy_score(y_test, y_pred))
    precision = safe_float(precision_score(y_test, y_pred, average="weighted", zero_division=0))
    recall    = safe_float(recall_score(y_test, y_pred, average="weighted", zero_division=0))
    f1        = safe_float(f1_score(y_test, y_pred, average="weighted", zero_division=0))

    roc_auc = None
    pr_auc  = None
    if y_proba is not None:
        try:
            if len(clases) == 2:
                roc_auc = safe_float(roc_auc_score(y_test, y_proba[:, 1]))
                pr_auc  = safe_float(average_precision_score(y_test, y_proba[:, 1]))
            else:
                roc_auc = safe_float(roc_auc_score(y_test, y_proba, multi_class="ovr", average="macro"))
        except Exception:
            pass

    return {
        "accuracy":  round(accuracy,  4) if accuracy  is not None else None,
        "precision": round(precision, 4) if precision is not None else None,
        "recall":    round(recall,    4) if recall    is not None else None,
        "f1_score":  round(f1,        4) if f1        is not None else None,
        "roc_auc":   round(roc_auc,   4) if roc_auc  is not None else None,
        "pr_auc":    round(pr_auc,    4) if pr_auc   is not None else None,
    }


def interpretar_matriz_confusion(matriz):
    if not matriz:
        return []
    try:
        matriz_np = np.array(matriz)
        total     = int(matriz_np.sum())
        correctos = int(np.trace(matriz_np))
        errores   = total - correctos
        interpretacion = [
            f"La matriz de confusión evalúa {total} registros.",
            f"Clasificados correctamente: {correctos}. Errores: {errores}."
        ]
        if len(matriz_np) == 2:
            tn, fp, fn, tp = int(matriz_np[0][0]), int(matriz_np[0][1]), int(matriz_np[1][0]), int(matriz_np[1][1])
            interpretacion += [
                f"Verdaderos positivos (TP): {tp}.",
                f"Verdaderos negativos (TN): {tn}.",
                f"Falsos positivos (FP): {fp}.",
                f"Falsos negativos (FN): {fn}."
            ]
        return interpretacion
    except Exception:
        return []


def ejecutar_clasificacion(df, target):
    try:
        X, y, preprocessor, clases, conversion_target, ohe_info = preparar_xy(df, target)

        if len(np.unique(y)) < 2:
            raise ValueError("La columna objetivo tiene una sola clase.")

        X_train, X_val, X_test, y_train, y_val, y_test = particionar_datos(X, y)

        # ── Catálogo completo de modelos (incluyendo los de la captura) ──
        modelos_base = {
            "Regresión Logística": LogisticRegression(max_iter=1200, random_state=42),
            "Naive Bayes": GaussianNB(),
            "Árbol de Decisión": DecisionTreeClassifier(random_state=42, max_depth=10),
            "KNN": KNeighborsClassifier(n_neighbors=5),
            "Random Forest": RandomForestClassifier(random_state=42, n_estimators=200, n_jobs=-1),
            "SVM": SVC(probability=True, random_state=42),
            "Red Neuronal": MLPClassifier(hidden_layer_sizes=(100, 50), max_iter=800, random_state=42),
        }
        if XGBOOST_OK:
            modelos_base["XGBoost"] = XGBClassifier(
                n_estimators=200, random_state=42,
                eval_metric="logloss", verbosity=0, use_label_encoder=False
            )
        if LIGHTGBM_OK:
            modelos_base["LightGBM"] = LGBMClassifier(
                n_estimators=200, random_state=42, verbose=-1
            )

        resultados = []
        roc_comparativas = []
        mejor_nombre = None
        mejor_score = -1
        mejor_y_pred = None
        mejor_y_proba = None

        for nombre, modelo in modelos_base.items():
            try:
                if nombre == "Naive Bayes":
                    X_tr_proc = preprocessor.fit_transform(X_train)
                    X_ts_proc = preprocessor.transform(X_test)
                    if hasattr(X_tr_proc, "toarray"):
                        X_tr_proc = X_tr_proc.toarray()
                        X_ts_proc = X_ts_proc.toarray()
                    modelo.fit(X_tr_proc, y_train)
                    y_pred  = modelo.predict(X_ts_proc)
                    y_proba = modelo.predict_proba(X_ts_proc) if hasattr(modelo, "predict_proba") else None
                else:
                    pipe = Pipeline([("pre", preprocessor), ("clf", modelo)])
                    pipe.fit(X_train, y_train)
                    y_pred  = pipe.predict(X_test)
                    y_proba = pipe.predict_proba(X_test) if hasattr(pipe.named_steps["clf"], "predict_proba") else None

                metricas = calcular_metricas(y_test, y_pred, y_proba, clases)
                resultados.append({"modelo": nombre, **metricas})

                if y_proba is not None and len(clases) == 2:
                    try:
                        fpr, tpr, _ = roc_curve(y_test, y_proba[:, 1])
                        roc_comparativas.append({
                            "modelo": nombre,
                            "auc": metricas["roc_auc"],
                            "fpr": [safe_float(x) for x in fpr],
                            "tpr": [safe_float(x) for x in tpr]
                        })
                    except Exception:
                        pass

                # Seleccionar mejor modelo por F1 ponderado
                score = metricas["f1_score"] or 0
                if score > mejor_score:
                    mejor_score   = score
                    mejor_nombre  = nombre
                    mejor_y_pred  = y_pred
                    mejor_y_proba = y_proba

            except Exception as e:
                resultados.append({
                    "modelo": nombre,
                    "accuracy": None, "precision": None, "recall": None,
                    "f1_score": None, "roc_auc": None, "pr_auc": None,
                    "error": str(e)
                })

        # Ordenar por f1_score descendente
        resultados_ord = sorted(
            resultados,
            key=lambda r: r.get("f1_score") or 0,
            reverse=True
        )

        # Matriz de confusión del mejor modelo
        matriz, matriz_labels = [], []
        if mejor_y_pred is not None:
            try:
                matriz = [[int(v) for v in row] for row in confusion_matrix(y_test, mejor_y_pred).tolist()]
                matriz_labels = [str(c) for c in clases]
            except Exception:
                pass

        # ROC del mejor modelo
        roc_data = None
        if mejor_y_proba is not None and len(clases) == 2:
            try:
                fpr, tpr, thresholds = roc_curve(y_test, mejor_y_proba[:, 1])
                roc_data = {
                    "fpr":        [safe_float(x) for x in fpr],
                    "tpr":        [safe_float(x) for x in tpr],
                    "thresholds": [safe_float(x) for x in thresholds]
                }
            except Exception:
                pass

        interpretacion = [
            "Partición: 70% entrenamiento / 15% validación / 15% prueba.",
            "Todas las columnas categóricas fueron transformadas con One-Hot Encoding.",
            "Las transformaciones se aplican dentro del Pipeline para evitar data leakage.",
            f"Se evaluaron {len(modelos_base)} modelos. El mejor fue seleccionado por F1-score ponderado."
        ]
        if mejor_nombre:
            mejor = next((r for r in resultados if r["modelo"] == mejor_nombre), None)
            if mejor:
                interpretacion.append(
                    f"Mejor modelo: {mejor_nombre} → "
                    f"Accuracy={mejor['accuracy']}, Precision={mejor['precision']}, "
                    f"Recall={mejor['recall']}, F1={mejor['f1_score']}, "
                    f"ROC-AUC={mejor['roc_auc']}, PR-AUC={mejor['pr_auc']}."
                )

        return limpiar_json({
            "tipo": "clasificacion",
            "target_usado": target,
            "conversion_target": conversion_target,
            "ohe_info": ohe_info,
            "particion": {"train": "70%", "validacion": "15%", "test": "15%"},
            "resultados_modelos": resultados_ord,
            "mejor_modelo": mejor_nombre,
            "mejor_score": safe_float(mejor_score),
            "matriz_confusion": matriz,
            "matriz_labels": matriz_labels,
            "interpretacion_matriz": interpretar_matriz_confusion(matriz),
            "roc": roc_data,
            "roc_comparativas": roc_comparativas,
            "clases": [str(c) for c in clases],
            "interpretacion": interpretacion,
            "modelos_disponibles": list(modelos_base.keys()),
            "xgboost_disponible": XGBOOST_OK,
            "lightgbm_disponible": LIGHTGBM_OK,
        })

    except Exception as e:
        traceback.print_exc()
        return {
            "tipo": "clasificacion",
            "target_usado": target,
            "error": str(e),
            "interpretacion": ["El análisis de clasificación encontró un error."]
        }


# ════════════════════════════════════════════════════════════════
# CLUSTERING
# ════════════════════════════════════════════════════════════════

def limpiar_dendrograma(dendro):
    def limpiar_coords(coords):
        resultado = []
        for fila in coords:
            fila_limpia = []
            for v in fila:
                try:
                    val = float(v)
                    fila_limpia.append(0.0 if (np.isnan(val) or np.isinf(val)) else round(val, 6))
                except Exception:
                    fila_limpia.append(0.0)
            resultado.append(fila_limpia)
        return resultado
    return {
        "icoord": limpiar_coords(dendro.get("icoord", [])),
        "dcoord": limpiar_coords(dendro.get("dcoord", [])),
        "ivl": [str(v) for v in dendro.get("ivl", [])]
    }


def ejecutar_clustering(df):
    try:
        df_model = df.copy().drop_duplicates()
        numericas, _ = detectar_columnas(df_model)
        if len(numericas) < 2:
            return {"tipo": "clustering", "error": "Se necesitan al menos 2 variables numéricas."}

        X = df_model[numericas].replace([np.inf, -np.inf], np.nan)
        X = X.dropna(axis=1, how="all")
        numericas = X.columns.tolist()
        if len(numericas) < 2:
            return {"tipo": "clustering", "error": "No quedaron columnas numéricas suficientes."}

        X = X.fillna(X.median(numeric_only=True))
        varianzas = X.var()
        X = X.loc[:, varianzas > 0]
        numericas = X.columns.tolist()
        if len(numericas) < 2:
            return {"tipo": "clustering", "error": "Columnas con varianza cero."}
        if len(X) < 5:
            return {"tipo": "clustering", "error": "Pocos registros para clustering."}

        scaler_cl = StandardScaler()
        X_scaled = scaler_cl.fit_transform(X)
        X_scaled = np.nan_to_num(X_scaled, nan=0.0, posinf=0.0, neginf=0.0)

        resultados_k = []
        mejor_k, mejor_score, mejores_labels = None, -1, None
        max_k = min(8, len(X) - 1)

        for k in range(2, max_k + 1):
            try:
                kmeans = KMeans(n_clusters=k, random_state=42, n_init=10)
                labels = kmeans.fit_predict(X_scaled)
                score  = silhouette_score(X_scaled, labels)
                if np.isnan(score) or np.isinf(score):
                    continue
                resultados_k.append({"k": int(k), "silhouette": round(float(score), 4)})
                if score > mejor_score:
                    mejor_score, mejor_k, mejores_labels = score, k, labels
            except Exception:
                pass

        jerarquico = None
        if mejor_k is not None:
            try:
                agg = AgglomerativeClustering(n_clusters=mejor_k)
                labels_h = agg.fit_predict(X_scaled)
                score_h  = silhouette_score(X_scaled, labels_h)
                if not (np.isnan(score_h) or np.isinf(score_h)):
                    jerarquico = {"clusters": int(mejor_k), "silhouette": round(float(score_h), 4)}
            except Exception:
                pass

        dendrograma = None
        try:
            muestra = X_scaled[:80] if len(X_scaled) > 80 else X_scaled
            muestra = np.nan_to_num(muestra, nan=0.0, posinf=0.0, neginf=0.0)
            Z = linkage(muestra, method="ward")
            dendrograma = limpiar_dendrograma(dendrogram(Z, no_plot=True))
        except Exception:
            pass

        perfiles, scatter = [], None
        if mejores_labels is not None:
            df_temp = df_model[numericas].copy()
            df_temp["cluster"] = mejores_labels
            for c in sorted(df_temp["cluster"].unique()):
                grupo = df_temp[df_temp["cluster"] == c]
                perfil = {
                    "cluster": int(c),
                    "cantidad": int(len(grupo)),
                    "porcentaje": round(float(len(grupo) / len(df_temp) * 100), 2),
                    "promedios": {}
                }
                for col in numericas[:8]:
                    val = safe_float(grupo[col].mean())
                    perfil["promedios"][col] = round(val, 3) if val is not None else None
                perfiles.append(perfil)

            if len(numericas) >= 2:
                scatter = {
                    "x_col": numericas[0],
                    "y_col": numericas[1],
                    "x": [safe_float(v) for v in df_model[numericas[0]].tolist()],
                    "y": [safe_float(v) for v in df_model[numericas[1]].tolist()],
                    "cluster": [int(v) for v in mejores_labels.tolist()]
                }

        interpretacion = ["Se aplicó aprendizaje no supervisado para segmentación."]
        if mejor_k is not None:
            interpretacion.append(
                f"Mejor número de clústeres: k={mejor_k}, silhouette={round(float(mejor_score), 4)}."
            )

        return limpiar_json({
            "tipo": "clustering",
            "variables_usadas": numericas,
            "kmeans": resultados_k,
            "mejor_k": int(mejor_k) if mejor_k is not None else None,
            "mejor_silhouette": round(float(mejor_score), 4) if mejor_k is not None else None,
            "jerarquico": jerarquico,
            "dendrograma": dendrograma,
            "scatter": scatter,
            "perfiles": perfiles,
            "interpretacion": interpretacion
        })

    except Exception as e:
        traceback.print_exc()
        return {"tipo": "clustering", "error": str(e)}


# ════════════════════════════════════════════════════════════════
# ANÁLISIS PRINCIPAL
# ════════════════════════════════════════════════════════════════

def analizar_dataset(df):
    df = limpiar_dataframe(df)
    filas, columnas = df.shape
    numericas, categoricas = detectar_columnas(df)
    nulos = {str(k): int(v) for k, v in df.isnull().sum().to_dict().items()}
    porcentaje_nulos = {str(k): safe_float(v) for k, v in (df.isnull().mean() * 100).round(2).to_dict().items()}
    duplicados = int(df.duplicated().sum())
    posibles_targets = detectar_targets(df)
    total_nulos = int(df.isnull().sum().sum())

    interpretaciones = [
        f"El dataset contiene {filas} filas y {columnas} columnas.",
        f"{len(numericas)} variables numéricas y {len(categoricas)} variables categóricas.",
        f"Valores nulos totales: {total_nulos}.",
        f"Filas duplicadas: {duplicados}.",
        f"Las columnas categóricas serán transformadas con One-Hot Encoding para todos los modelos."
    ]

    try:
        eda = autoeda(df)
    except Exception as e:
        traceback.print_exc()
        eda = {
            "error": str(e),
            "resumen_numerico": {}, "resumen_categorico": {}, "outliers": {},
            "correlacion": {}, "correlaciones_altas": [], "histogramas": {},
            "barras": {}, "interpretaciones_eda": ["No se pudo completar el EDA."]
        }

    limpieza = {
        "nulos_total": total_nulos,
        "duplicados": duplicados,
        "columnas_eliminadas_vacias": 0,
        "interpretacion": [
            "Limpieza automática: normalización de columnas, conversión de texto a número, procesamiento de fechas.",
            "Los nulos se imputan dentro del Pipeline (mediana para numéricas, moda para categóricas).",
            "Los duplicados se eliminan antes del modelado.",
            "Las columnas categóricas se transforman completamente con One-Hot Encoding."
        ]
    }

    clustering = ejecutar_clustering(df)

    ml = None
    recomendacion = "clustering"
    interpretacion_recomendacion = "No se detectó columna objetivo. Se aplicó clustering."

    if posibles_targets:
        target = posibles_targets[0]["columna"]
        ml = ejecutar_clasificacion(df, target)
        recomendacion = "clasificacion"
        interpretacion_recomendacion = (
            f"Columna objetivo detectada: '{target}'. "
            "Se evaluaron todos los modelos con OHE en columnas categóricas."
        )

    try:
        vista_previa = df.head(10).replace({np.nan: None}).replace([np.inf, -np.inf], None).to_dict(orient="records")
    except Exception:
        vista_previa = []

    return limpiar_json({
        "filas": int(filas),
        "columnas": int(columnas),
        "columnas_dataset": [str(c) for c in df.columns.tolist()],
        "variables_numericas": [str(c) for c in numericas],
        "variables_categoricas": [str(c) for c in categoricas],
        "nulos": nulos,
        "porcentaje_nulos": porcentaje_nulos,
        "duplicados": duplicados,
        "posibles_targets": posibles_targets,
        "recomendacion": recomendacion,
        "interpretacion_recomendacion": interpretacion_recomendacion,
        "interpretaciones": interpretaciones,
        "tipos_datos": {str(k): str(v) for k, v in df.dtypes.astype(str).to_dict().items()},
        "vista_previa": vista_previa,
        "limpieza": limpieza,
        "eda": eda,
        "ml": ml,
        "clustering": clustering
    })


# ════════════════════════════════════════════════════════════════
# RUTAS
# ════════════════════════════════════════════════════════════════

@app.route("/api/upload", methods=["POST"])
def upload_csv():
    if "file" not in request.files:
        return json_response({"error": "No se recibió ningún archivo."}, 400)
    file = request.files["file"]
    if file.filename == "":
        return json_response({"error": "No se seleccionó ningún archivo."}, 400)
    try:
        df = leer_csv_universal(file)
    except Exception as e:
        traceback.print_exc()
        return json_response({"error": "No se pudo leer el CSV.", "detalle": str(e)}, 400)

    if df.empty:
        return json_response({"error": "El CSV está vacío."}, 400)

    print(f"[OK] CSV: {df.shape[0]} filas × {df.shape[1]} columnas")
    print(f"[OK] Columnas: {df.columns.tolist()}")

    try:
        resultado = analizar_dataset(df)
    except Exception as e:
        traceback.print_exc()
        return json_response({"error": "Falló el análisis.", "detalle": str(e)}, 500)

    try:
        respuesta = limpiar_json({"mensaje": "Archivo procesado correctamente", "archivo": file.filename, "analisis": resultado})
        texto_json = json.dumps(respuesta, ensure_ascii=False, allow_nan=False)
    except Exception as e:
        traceback.print_exc()
        return json_response({"error": "Error de serialización.", "detalle": str(e)}, 500)

    return Response(texto_json, status=200, mimetype="application/json")


@app.route("/api/health", methods=["GET"])
def health():
    return json_response({
        "status": "OK",
        "xgboost": XGBOOST_OK,
        "lightgbm": LIGHTGBM_OK
    })


@app.route("/", methods=["GET"])
def home():
    return json_response({"mensaje": "Backend Flask ML Pro", "rutas": ["/api/health", "/api/upload"]})


if __name__ == "__main__":
    app.run(debug=True, port=5000)
