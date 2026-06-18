# Company Packs Specification

This document defines the schema format, import validation rules, and manual override procedures for company-specific interview packs uploaded by Placement Officers.

---

## 1. CSV Schema Specification

Every CSV upload must strictly adhere to the following column headers and data types:

| Column | Type | Allowed Values | Description |
|---|---|---|---|
| **Company** | String | Max 100 characters | Name of the hiring firm. |
| **Role** | String | Max 100 characters | Job role classification (e.g., `Backend`, `Frontend`, `HR`). |
| **Question** | String | Text | The question prompt text to synthesize/deliver. |
| **Expected Concepts** | String | List separated by `\|` | Fundamental keywords and concepts the candidate must cover. |
| **Weight** | Integer | $1$ to $10$ | Importance multiplier for evaluating this question's score. |
| **Difficulty** | String | `Easy`, `Medium`, `Hard` | Case-insensitive question difficulty rating. |
| **Bloom Level** | String | `remember`, `understand`, `apply`, `analyze`, `evaluate`, `create` | Optional (default: `remember` if omitted). |

---

## 2. CSV Example Raw Format

```csv
Company,Role,Question,Expected Concepts,Weight,Difficulty,Bloom Level
TCS,Backend,What is REST API?,HTTP|Stateless|Client-Server,5,Easy,understand
Google,Backend,Explain B-Tree search index performance.,B-Tree|Logarithmic|O(log n)|Disk I/O,10,Hard,analyze
Accenture,HR,Why do you want to join our company?,Culture|Values|Growth|Innovation,3,Easy,remember
```

---

## 3. CSV Import Validation Rules (Backend Parser)

1. **Format Validation:** Files must contain valid UTF-8 headers. Any missing columns will trigger a validation failure immediately.
2. **Keyword Splitting:** The parser splits the `Expected Concepts` column using the `|` character into a PostgreSQL string array (`VARCHAR[]`).
3. **Rollback Safety:** All row inserts must execute inside a `transaction.atomic()` context. If row #14 fails validation, the entire pack update is rolled back.
4. **Stale Index Prevention:** When a new version of a company pack is successfully uploaded, the Celery background worker rebuilds the ChromaDB collection for that company, marking the previous version `is_active = False` in SQL and archiving the old index files.
