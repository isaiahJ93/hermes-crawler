// Minimal, dependency-free JSON-Schema-subset validator (M1).
//
// Supports exactly what the contracts schemas use: type, required, properties,
// items, enum, minLength, minimum, maximum, minItems. Deterministic, fail-closed:
// unknown schema keywords are ignored (they document intent), but structural
// violations always surface. Deep business invariants (P1–P5, dual-axis) live in
// lint.ts, not here.

export interface SchemaNode {
  type?: "object" | "array" | "string" | "number" | "boolean";
  required?: string[];
  properties?: Record<string, SchemaNode>;
  items?: SchemaNode;
  enum?: readonly unknown[];
  minLength?: number;
  minItems?: number;
  minimum?: number;
  maximum?: number;
  description?: string;
}

export interface ValidationError {
  path: string;
  message: string;
}

function typeOf(v: unknown): string {
  if (Array.isArray(v)) return "array";
  if (v === null) return "null";
  return typeof v;
}

export function validateSchema(
  value: unknown,
  schema: SchemaNode,
  path = "$",
): ValidationError[] {
  const errors: ValidationError[] = [];
  if (schema.type) {
    const actual = typeOf(value);
    if (actual !== schema.type) {
      errors.push({ path, message: `expected ${schema.type}, got ${actual}` });
      return errors; // no point descending into a mistyped node
    }
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push({
      path,
      message: `value ${JSON.stringify(value)} not in enum [${schema.enum.join(", ")}]`,
    });
  }
  if (schema.type === "string" && typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push({ path, message: `string shorter than minLength ${schema.minLength}` });
    }
  }
  if (schema.type === "number" && typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) {
      errors.push({ path, message: `${value} < minimum ${schema.minimum}` });
    }
    if (schema.maximum !== undefined && value > schema.maximum) {
      errors.push({ path, message: `${value} > maximum ${schema.maximum}` });
    }
  }
  if (schema.type === "object" && typeOf(value) === "object") {
    const obj = value as Record<string, unknown>;
    for (const req of schema.required ?? []) {
      if (obj[req] === undefined) {
        errors.push({ path, message: `missing required property "${req}"` });
      }
    }
    if (schema.properties) {
      for (const [key, sub] of Object.entries(schema.properties)) {
        if (obj[key] !== undefined) {
          errors.push(...validateSchema(obj[key], sub, `${path}.${key}`));
        }
      }
    }
  }
  if (schema.type === "array" && Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) {
      errors.push({ path, message: `array shorter than minItems ${schema.minItems}` });
    }
    if (schema.items) {
      value.forEach((item, i) => {
        errors.push(...validateSchema(item, schema.items as SchemaNode, `${path}[${i}]`));
      });
    }
  }
  return errors;
}
