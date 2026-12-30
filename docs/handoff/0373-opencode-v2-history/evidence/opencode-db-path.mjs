// 0373 §8 — OpenCode 1.x의 `db path`와 2.x의 `debug paths`가 같은 저장 위치를 말하는지 잰다.
// 다르면 1.x 앱이 보관한 대화를 2.x에서 "저장 경로가 변경되었습니다"로 막는다.
//
//   (app 폴더에서) node ../docs/handoff/0373-opencode-v2-history/evidence/opencode-db-path.mjs
//
// 1.x의 플랫폼 패키지와 2.x의 두 버전을 받는다. 임시 폴더를 홈으로 쓰고, PC의 OpenCode는 건드리지 않는다.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";

const V1 = "1.18.27";
const { ensure, versions } = await import(
  pathToFileURL(join(process.cwd(), "scripts", "opencode-cli.mjs"))
);
const windows = process.platform === "win32";
const root = realpathSync.native(mkdtempSync(join(tmpdir(), "oo-db-path-")));
const home = join(root, "home");
const work = join(root, "work");
for (const folder of [home, work, join(root, "data")]) mkdirSync(folder);

const name = `opencode-${windows ? "windows" : process.platform}-${process.arch}`;
execFileSync(
  windows ? "npm.cmd" : "npm",
  [
    ...["install", `${name}@${V1}`, "--prefix", join(root, "v1")],
    ...["--ignore-scripts", "--no-audit", "--no-fund", "--loglevel=error"],
  ],
  { stdio: "inherit", shell: windows },
);
const binary = join(
  root,
  "v1",
  "node_modules",
  name,
  "bin",
  windows ? "opencode.exe" : "opencode",
);

/** 저장 위치에 영향을 주는 값만 바꾼다. 나머지는 PC의 것을 쓰되 OpenCode와 XDG의 것은 뺀다. */
const clean = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !/^(OPENCODE|XDG_)/i.test(key)),
);
const cases = {
  "아무것도 적지 않음": {},
  XDG_DATA_HOME: { XDG_DATA_HOME: join(root, "data") },
  "XDG_DATA_HOME 상대 경로": { XDG_DATA_HOME: "rel" },
  "OPENCODE_DB 절대 경로": { OPENCODE_DB: join(root, "data", "my.db") },
  "OPENCODE_DB 이름": { OPENCODE_DB: "my.db" },
};
const ask = (file, args, env) => {
  const options = { cwd: work, env, encoding: "utf8", windowsHide: true };
  const { stdout = "", stderr, status } = spawnSync(file, args, options);
  if (status !== 0) throw new Error(`${args.join(" ")}: ${status} ${stderr}`);
  return stdout;
};
let different = 0;
for (const [title, extra] of Object.entries(cases)) {
  const env = { ...clean, HOME: home, USERPROFILE: home, ...extra };
  const old = ask(binary, ["db", "path"], env).trim();
  console.log(`\n${title}\n  ${V1.padEnd(8)} ${old.replace(root, "<root>")}`);
  // 1.x 앱은 상대 경로를 받으면 대화를 보관하지 않았다. 맞출 것이 없다.
  if (!isAbsolute(old)) continue;
  for (const version of versions()) {
    const now =
      /^db\s+(.+)$/m
        .exec(ask(ensure(version), ["debug", "paths"], env))?.[1]
        .trim() ?? "";
    if (now !== old) different++;
    console.log(
      `  ${version.padEnd(8)} ${now.replace(root, "<root>")} ${now === old ? "=" : "다름"}`,
    );
  }
}
rmSync(root, { recursive: true, force: true, maxRetries: 5 });
console.log(different ? `\n다른 것 ${different}개` : "\n모두 같다");
process.exit(different ? 1 : 0);
