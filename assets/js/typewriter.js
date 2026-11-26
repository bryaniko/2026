// typewriter.js — hero terminal that types out skills, languages and frameworks.
// No dependencies. Edit SNIPPETS to change what gets typed.

const SNIPPETS = [
    {
        file: "xreyzen.js",
        code: `const xreyzen = {
  name: "Bryan Iko Rismaputra",
  roles: [
    "Creative Developer",
    "3D Artist",
    "Game Developer",
  ],
  focus: "3D on the web",
};`,
    },
    {
        file: "languages.js",
        code: `const languages = [
  "HTML", "CSS", "JavaScript",
  "PHP", "C++",
  "C#", // basics
];`,
    },
    {
        file: "frameworks.js",
        code: `export const frameworks = {
  frontend: ["React", "Bootstrap 5"],
  backend: ["Laravel", "PHP/MySQL"],
  mobile: ["Flutter"], // basics
  api: ["FastAPI"], // exploring
};`,
    },
    {
        file: "creative.js",
        code: `const creative = {
  model: ["Blender", "GLB / glTF"],
  web3d: ["three.js", "WebGL"], // exploring
  motion: ["anime.js"],
  design: ["Figma"],
};`,
    },
    {
        file: "tools.js",
        code: `const tools = [
  "Git", "GitHub",
  "VS Code", "MCP",
];`,
    },
];

// comment | string | keyword | property (identifier before : or =) | word | other
const TOKEN = /(\/\/.*$)|("[^"]*")|\b(const|let|export|return)\b|([A-Za-z_][\w]*)(?=\s*[:=])|([\w$]+)|(\s+|.)/g;

function tokenize(line) {
    const out = [];
    let m;
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(line))) {
        const cls = m[1] ? "c" : m[2] ? "s" : m[3] ? "k" : m[4] ? "p" : "";
        if (out.length && out[out.length - 1][0] === cls) out[out.length - 1][1] += m[0];
        else out.push([cls, m[0]]);
    }
    return out;
}

const parsed = SNIPPETS.map((s) => ({ file: s.file, lines: s.code.split("\n").map(tokenize) }));

const delayFor = (ch) => (ch === " " ? 16 : ",;".includes(ch) ? 110 : ch === "\n" ? 160 : 26 + Math.random() * 34);

export function initTypewriter({ reduced = false } = {}) {
    const root = document.getElementById("term");
    if (!root) return null;
    const tabs = root.querySelector(".term__tabs");
    const code = root.querySelector(".term__code");
    const sr = root.querySelector(".term__sr");

    const caret = document.createElement("span");
    caret.className = "term__caret";
    caret.setAttribute("aria-hidden", "true");

    // screen readers get the plain list; the animated code is aria-hidden
    sr.innerHTML = parsed
        .map((s) => {
            const words = [];
            s.lines.forEach((l) => l.forEach(([c, t]) => c === "s" && words.push(t.replace(/"/g, ""))));
            return `<li>${s.file.replace(".js", "")}: ${words.join(", ")}</li>`;
        })
        .join("");

    tabs.innerHTML = parsed
        .map((s, i) => `<button type="button" class="term__tab" data-i="${i}" aria-pressed="false">${s.file}</button>`)
        .join("");
    const tabEls = Array.from(tabs.children);

    let run = 0;
    let paused = false;
    let current = 0;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const tick = async (ms, my) => {
        await sleep(ms);
        while (paused && my === run) await sleep(250);
        return my === run;
    };

    function mark(i) {
        current = i;
        tabEls.forEach((t, k) => t.setAttribute("aria-pressed", String(k === i)));
    }

    function renderStatic(i) {
        run++;
        mark(i);
        code.textContent = "";
        let row;
        parsed[i].lines.forEach((line) => {
            row = document.createElement("div");
            row.className = "line";
            line.forEach(([cls, text]) => {
                const s = document.createElement("span");
                if (cls) s.className = `t-${cls}`;
                s.textContent = text;
                row.append(s);
            });
            code.append(row);
        });
        row.append(caret);
        caret.dataset.idle = "true";
    }

    async function play(i) {
        const my = ++run;
        mark(i);
        code.style.opacity = "1";
        code.textContent = "";
        caret.dataset.idle = "false";
        for (const line of parsed[i].lines) {
            const row = document.createElement("div");
            row.className = "line";
            code.append(row);
            row.append(caret);
            for (const [cls, text] of line) {
                const span = document.createElement("span");
                if (cls) span.className = `t-${cls}`;
                row.insertBefore(span, caret);
                for (const ch of text) {
                    span.textContent += ch;
                    if (!(await tick(delayFor(ch), my))) return;
                }
            }
            if (!(await tick(delayFor("\n"), my))) return;
        }
        caret.dataset.idle = "true";
        if (!(await tick(4200, my))) return;
        code.style.opacity = "0"; // fade out, then the next file types in
        if (!(await tick(280, my))) return;
        play((i + 1) % parsed.length);
    }

    tabs.addEventListener("click", (e) => {
        const b = e.target.closest("[data-i]");
        if (!b) return;
        const i = Number(b.dataset.i);
        reduced ? renderStatic(i) : play(i);
    });

    if (reduced) {
        renderStatic(0);
        return { stop() { } };
    }

    const io = new IntersectionObserver((en) => (paused = !en[0].isIntersecting), { threshold: 0.05 });
    io.observe(root);
    document.addEventListener("visibilitychange", () => (paused = document.hidden));
    setTimeout(() => play(0), 900); // after the hero intro
    return { stop: () => run++ };
}
