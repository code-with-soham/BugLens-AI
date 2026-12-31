import { parse } from "@babel/parser";
export function checkFile(path, source, identify = false) {
  const found = [];
  const add = (node, rule, title, fix, priority = "Medium") => {
    if (found.length < 30)
      found.push({
        path,
        line: node?.loc?.start?.line || 1,
        rule,
        title,
        fix,
        priority,
        ...(identify
          ? {
              signature:
                node?.start == null
                  ? rule
                  : source.slice(node.start, node.end).trim(),
            }
          : {}),
      });
  };
  if (path.endsWith(".json")) {
    try {
      JSON.parse(source);
    } catch {
      add(
        null,
        "json",
        "Invalid JSON",
        "Check the file for missing delimiters, comments or trailing commas. Confirm it is intended as strict JSON.",
        "High",
      );
    }
    return found;
  }
  let root;
  try {
    const ts = /\.[cm]?tsx?$/.test(path);
    root = parse(source, {
      sourceType: "unambiguous",
      allowReturnOutsideFunction: true,
      plugins: [
        ...(ts ? ["typescript"] : []),
        ...(!ts || path.endsWith("tsx") ? ["jsx"] : []),
        "decorators-legacy",
        "importAttributes",
      ],
    });
  } catch (error) {
    add(
      { loc: { start: error.loc } },
      "parse",
      "Source could not be parsed",
      "Check syntax near this line and verify your build uses the expected language and parser plugins.",
      "High",
    );
    return found;
  }
  const nodes = [root.program];
  while (nodes.length && found.length < 30) {
    const n = nodes.pop();
    if (
      [
        "IfStatement",
        "WhileStatement",
        "DoWhileStatement",
        "ForStatement",
        "ConditionalExpression",
      ].includes(n.type) &&
      n.test?.type === "AssignmentExpression" &&
      !n.test.extra?.parenthesized
    )
      add(
        n.test,
        "condition",
        "Assignment used as a condition",
        "Check whether this should compare values with ===. If assignment is intentional, make it explicit.",
      );
    if (
      n.type === "BinaryExpression" &&
      ["==", "===", "!=", "!=="].includes(n.operator)
    ) {
      if (
        [n.left, n.right].some(
          (v) => v.type === "Identifier" && v.name === "NaN",
        )
      )
        add(
          n,
          "nan",
          "Comparison with NaN gives a constant result",
          "Use Number.isNaN(value) or its negation after checking the input type.",
          "High",
        );
      if (
        [n.left, n.right].some((v) =>
          ["ArrayExpression", "ObjectExpression"].includes(v.type),
        ) &&
        ["===", "!=="].includes(n.operator)
      )
        add(
          n,
          "reference",
          "Strict comparison with a new object",
          "Compare the relevant fields or check the array length instead of comparing object identities.",
        );
    }
    if (
      n.type === "CallExpression" &&
      n.callee.type === "MemberExpression" &&
      !n.callee.computed &&
      n.callee.property.name === "forEach" &&
      n.arguments[0]?.async
    )
      add(
        n,
        "async",
        "forEach does not wait for an async callback",
        "If completion matters, await a for…of loop or Promise.all over map and handle rejections.",
      );
    if (n.type === "SwitchStatement") {
      const seen = new Set();
      for (const c of n.cases) {
        if (
          !["StringLiteral", "NumericLiteral", "BooleanLiteral"].includes(
            c.test?.type,
          )
        )
          continue;
        const key = JSON.stringify(c.test.value);
        if (seen.has(key))
          add(
            c,
            "case",
            "Duplicate switch case",
            "Remove the duplicate case or correct the value that should select this branch.",
          );
        seen.add(key);
      }
    }
    if (n.type === "BlockStatement") {
      const i = n.body.findIndex((v) =>
        [
          "ReturnStatement",
          "ThrowStatement",
          "BreakStatement",
          "ContinueStatement",
        ].includes(v.type),
      );
      const dead =
        i < 0
          ? null
          : n.body
              .slice(i + 1)
              .find(
                (v) =>
                  !["FunctionDeclaration", "EmptyStatement"].includes(v.type),
              );
      if (dead)
        add(
          dead,
          "dead",
          "Unreachable statement",
          "Move required work before the control transfer or remove the unreachable code.",
        );
    }
    for (const child of Object.values(n)) {
      if (Array.isArray(child)) {
        for (const item of child) if (item?.type) nodes.push(item);
      } else if (child?.type) nodes.push(child);
    }
  }
  return found;
}
