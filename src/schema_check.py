"""A small JSON Schema checker (standard library only) for the subset used here.

Supports: type (incl. lists of types), required, properties,
additionalProperties (bool), items, enum, const, minimum, maximum,
exclusiveMinimum, minItems, maxItems, uniqueItems, minLength, maxLength, and
pattern. The whole schema is walked before any value is checked: an
unimplemented keyword, an unknown type name or a pattern that does not compile
raises SchemaError, even in a part of the schema a given record never reaches.
Returns a list of problems; empty means valid.

Patterns follow JSON Schema's ECMA-262 semantics as far as this file needs:
they are searched (match anywhere unless anchored), \\d and \\w are ASCII, and
`$` outside a character class means the end of the string. Python's `$` also
matches before a final newline, so it is translated to `\\Z` before compiling;
without that, "1.0.0\\n" would pass "^1\\.0\\.0$". Not translated: ECMA's `[]`
and `[^]` classes and Unicode \\s, which no schema here uses.
"""
from __future__ import annotations

import math
import re

_TYPES = {
    "object": lambda v: isinstance(v, dict),
    "array": lambda v: isinstance(v, list),
    "string": lambda v: isinstance(v, str),
    "integer": lambda v: isinstance(v, int) and not isinstance(v, bool),
    # An int is always a finite number. math.isfinite(int) converts to float and
    # raises OverflowError above ~1e308, so only floats go through it.
    "number": lambda v: (isinstance(v, int) and not isinstance(v, bool))
    or (isinstance(v, float) and math.isfinite(v)),
    "boolean": lambda v: isinstance(v, bool),
    "null": lambda v: v is None,
}


KEYWORDS = {"type", "required", "properties", "additionalProperties", "items", "enum", "const", "minimum",
            "maximum", "exclusiveMinimum", "minItems", "maxItems", "uniqueItems", "minLength", "maxLength",
            "pattern"}
ANNOTATIONS = {"$schema", "$id", "$comment", "title", "description", "examples", "default"}
_COUNTS = ("minItems", "maxItems", "minLength", "maxLength")
_BOUNDS = ("minimum", "maximum", "exclusiveMinimum")


class SchemaError(ValueError):
    """The schema uses something this checker does not implement (never silently ignored)."""


def ecma_pattern(pattern: str) -> str:
    """Rewrite an ECMA-262 pattern so Python's re reads `$` as ECMA does (end of input only)."""
    out, i, in_class = [], 0, False
    while i < len(pattern):
        c = pattern[i]
        if c == "\\":
            out.append(pattern[i:i + 2])
            i += 2
            continue
        if in_class:
            if c == "]":
                in_class = False
        elif c == "[":
            in_class = True
        elif c == "$":
            c = r"\Z"
        out.append(c)
        i += 1
    return "".join(out)


_COMPILED: dict[str, re.Pattern] = {}


def _compiled(pattern: str, where: str) -> re.Pattern:
    if pattern not in _COMPILED:
        try:
            _COMPILED[pattern] = re.compile(ecma_pattern(pattern), re.ASCII)
        except re.error as e:
            raise SchemaError(f"schema at {where}: pattern {pattern!r} does not compile: {e}") from None
    return _COMPILED[pattern]


def check_schema(schema, where: str = "$") -> None:
    """Walk every subschema; raise SchemaError for anything this checker would not enforce."""
    if not isinstance(schema, dict):
        raise SchemaError(f"schema at {where} is not an object")
    unknown = set(schema) - KEYWORDS - ANNOTATIONS
    if unknown:
        raise SchemaError(f"schema at {where} uses keywords this checker does not implement: {sorted(unknown)}")
    if "additionalProperties" in schema and not isinstance(schema["additionalProperties"], bool):
        raise SchemaError(f"schema at {where}: only boolean additionalProperties is implemented")
    if "type" in schema:
        t = schema["type"]
        types = t if isinstance(t, list) else [t]
        bad = [x for x in types if not isinstance(x, str) or x not in _TYPES]
        if bad or not types:
            raise SchemaError(f"schema at {where}: unknown type name(s) {bad or types!r}")
    for k in _COUNTS:
        if k in schema and (not isinstance(schema[k], int) or isinstance(schema[k], bool) or schema[k] < 0):
            raise SchemaError(f"schema at {where}: {k} must be a non-negative integer")
    for k in _BOUNDS:
        if k in schema and (not isinstance(schema[k], (int, float)) or isinstance(schema[k], bool)):
            raise SchemaError(f"schema at {where}: {k} must be a number")
    if "uniqueItems" in schema and not isinstance(schema["uniqueItems"], bool):
        raise SchemaError(f"schema at {where}: uniqueItems must be a boolean")
    if "enum" in schema and not isinstance(schema["enum"], list):
        raise SchemaError(f"schema at {where}: enum must be an array")
    if "required" in schema and not (isinstance(schema["required"], list)
                                     and all(isinstance(k, str) for k in schema["required"])):
        raise SchemaError(f"schema at {where}: required must be an array of strings")
    if "pattern" in schema:
        if not isinstance(schema["pattern"], str):
            raise SchemaError(f"schema at {where}: pattern must be a string")
        _compiled(schema["pattern"], where)
    if "properties" in schema:
        if not isinstance(schema["properties"], dict):
            raise SchemaError(f"schema at {where}: properties must be an object")
        for k, sub in schema["properties"].items():
            check_schema(sub, f"{where}.{k}")
    if "items" in schema:
        check_schema(schema["items"], f"{where}[]")


def _key(v):
    """A hashable form under JSON equality: 1 == 1.0, but true != 1."""
    if isinstance(v, bool):
        return ("b", v)
    if isinstance(v, (int, float)):
        return ("n", v)
    if isinstance(v, str):
        return ("s", v)
    if v is None:
        return ("z",)
    if isinstance(v, list):
        return ("a", tuple(_key(x) for x in v))
    if isinstance(v, dict):
        return ("o", tuple(sorted((k, _key(x)) for k, x in v.items())))
    raise TypeError(f"not a JSON value: {type(v).__name__}")


def check(value, schema: dict, where: str = "$") -> list[str]:
    check_schema(schema, where)
    return _check(value, schema, where)


def _check(value, schema: dict, where: str) -> list[str]:
    out: list[str] = []
    t = schema.get("type")
    if t is not None:
        types = t if isinstance(t, list) else [t]
        if not any(_TYPES[x](value) for x in types):
            return [f"{where}: expected {'/'.join(types)}, got {type(value).__name__}"]
    if "const" in schema and value != schema["const"]:
        out.append(f"{where}: must be {schema['const']!r}")
    if "enum" in schema and value not in schema["enum"]:
        out.append(f"{where}: {value!r} not in {schema['enum']}")
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            out.append(f"{where}: {value} < {schema['minimum']}")
        if "exclusiveMinimum" in schema and value <= schema["exclusiveMinimum"]:
            out.append(f"{where}: {value} <= {schema['exclusiveMinimum']}")
        if "maximum" in schema and value > schema["maximum"]:
            out.append(f"{where}: {value} > {schema['maximum']}")
    if isinstance(value, str):
        # Code points, as JSON Schema counts them (Python's len does the same).
        if "minLength" in schema and len(value) < schema["minLength"]:
            out.append(f"{where}: shorter than {schema['minLength']} characters")
        if "maxLength" in schema and len(value) > schema["maxLength"]:
            out.append(f"{where}: longer than {schema['maxLength']} characters")
        if "pattern" in schema and not _compiled(schema["pattern"], where).search(value):
            out.append(f"{where}: {value!r} does not match {schema['pattern']}")
    if isinstance(value, list):
        if "minItems" in schema and len(value) < schema["minItems"]:
            out.append(f"{where}: fewer than {schema['minItems']} items")
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            out.append(f"{where}: more than {schema['maxItems']} items")
        if schema.get("uniqueItems") is True:
            seen = set()
            for i, v in enumerate(value):
                k = _key(v)
                if k in seen:
                    out.append(f"{where}[{i}]: duplicates an earlier item")
                seen.add(k)
        if "items" in schema:
            for i, v in enumerate(value):
                out += _check(v, schema["items"], f"{where}[{i}]")
    if isinstance(value, dict):
        for k in schema.get("required", []):
            if k not in value:
                out.append(f"{where}: missing {k!r}")
        props = schema.get("properties", {})
        for k, v in value.items():
            if k in props:
                out += _check(v, props[k], f"{where}.{k}")
            elif schema.get("additionalProperties") is False:
                out.append(f"{where}: unexpected field {k!r}")
    return out
