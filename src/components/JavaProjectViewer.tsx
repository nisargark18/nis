import { useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderOpen } from 'lucide-react';

import pomXml from '../../java-bedfinder/pom.xml?raw';
import bedFinderServerJava from '../../java-bedfinder/src/main/java/com/bedfinder/BedFinderServer.java?raw';
import hospitalJava from '../../java-bedfinder/src/main/java/com/bedfinder/model/Hospital.java?raw';
import hospitalRepositoryJava from '../../java-bedfinder/src/main/java/com/bedfinder/repository/HospitalRepository.java?raw';
import hospitalHandlerJava from '../../java-bedfinder/src/main/java/com/bedfinder/handler/HospitalHandler.java?raw';
import standaloneHtml from '../../java-bedfinder/frontend/index.html?raw';
import standaloneCss from '../../java-bedfinder/frontend/styles.css?raw';
import standaloneJs from '../../java-bedfinder/frontend/app.js?raw';
import readmeMd from '../../java-bedfinder/README.md?raw';

interface ProjectFile {
  path: string;
  fileName: string;
  group: 'Maven & Docs' | 'Java Backend' | 'Frontend (HTML/CSS/JS)';
  note: string;
  content: string;
}

const PROJECT_FILES: ProjectFile[] = [
  {
    path: 'java-bedfinder/pom.xml',
    fileName: 'pom.xml',
    group: 'Maven & Docs',
    note: 'Maven configuration with Java 17, Gson 2.11.0, and exec-maven-plugin.',
    content: pomXml,
  },
  {
    path: 'java-bedfinder/README.md',
    fileName: 'README.md',
    group: 'Maven & Docs',
    note: 'Folder structure, IntelliJ IDEA setup guide, API table, testing steps, and future ideas.',
    content: readmeMd,
  },
  {
    path: 'java-bedfinder/src/main/java/com/bedfinder/BedFinderServer.java',
    fileName: 'BedFinderServer.java',
    group: 'Java Backend',
    note: 'Main entry point starting com.sun.net.httpserver.HttpServer on port 8080.',
    content: bedFinderServerJava,
  },
  {
    path: 'java-bedfinder/src/main/java/com/bedfinder/model/Hospital.java',
    fileName: 'Hospital.java',
    group: 'Java Backend',
    note: 'Hospital data model with General, ICU, and Emergency bed counts.',
    content: hospitalJava,
  },
  {
    path: 'java-bedfinder/src/main/java/com/bedfinder/repository/HospitalRepository.java',
    fileName: 'HospitalRepository.java',
    group: 'Java Backend',
    note: 'Thread-safe demonstration hospital records for Bengaluru, Tumakuru, Mysuru, Mangaluru, and Hubballi.',
    content: hospitalRepositoryJava,
  },
  {
    path: 'java-bedfinder/src/main/java/com/bedfinder/handler/HospitalHandler.java',
    fileName: 'HospitalHandler.java',
    group: 'Java Backend',
    note: 'REST handler with CORS headers, city validation, filtering, and JSON responses.',
    content: hospitalHandlerJava,
  },
  {
    path: 'java-bedfinder/frontend/index.html',
    fileName: 'index.html',
    group: 'Frontend (HTML/CSS/JS)',
    note: 'Semantic HTML5 page with BedFinder logo, search form, and bed category tabs.',
    content: standaloneHtml,
  },
  {
    path: 'java-bedfinder/frontend/styles.css',
    fileName: 'styles.css',
    group: 'Frontend (HTML/CSS/JS)',
    note: 'Clean responsive blue-and-white stylesheet for laptop and mobile screens.',
    content: standaloneCss,
  },
  {
    path: 'java-bedfinder/frontend/app.js',
    fileName: 'app.js',
    group: 'Frontend (HTML/CSS/JS)',
    note: 'Vanilla JavaScript client connecting to http://localhost:8080/api.',
    content: standaloneJs,
  },
];

const TEST_CASES = [
  { input: 'Bengaluru', action: 'Click Search', expected: '5 Bengaluru hospitals displayed; no other cities.' },
  { input: 'Tumakuru', action: 'Click Search', expected: '4 Tumakuru hospitals displayed; no other cities.' },
  { input: 'Bangalore / Tumkur', action: 'Click Search', expected: 'Maps cleanly to Bengaluru / Tumakuru records.' },
  { input: 'Atlantis', action: 'Click Search', expected: 'Clear "No hospitals found" message shown.' },
  { input: 'A or 123$', action: 'Click Search', expected: 'Inline validation error (HTTP 400 on backend).' },
  { input: 'ICU tab', action: 'Click ICU', expected: 'Shows only hospitals with available ICU beds.' },
  { input: 'Refresh Beds', action: 'Click button', expected: 'POST /api/hospitals/refresh updates bed counts and timestamp.' },
];

export function JavaProjectViewer() {
  const [selectedPath, setSelectedPath] = useState(PROJECT_FILES[2].path);
  const [copied, setCopied] = useState(false);

  const activeFile = PROJECT_FILES.find((f) => f.path === selectedPath) ?? PROJECT_FILES[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in restricted iframes
    }
  };

  const handleDownload = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeFile.fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const groups: Array<ProjectFile['group']> = [
    'Java Backend',
    'Frontend (HTML/CSS/JS)',
    'Maven & Docs',
  ];

  return (
    <section id="java-project" className="py-12 border-t border-slate-200">
      <div className="max-w-3xl">
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          Complete Java HttpServer & Maven Project
        </h2>
        <p className="mt-2 text-slate-600">
          Every Java backend file, Maven configuration, and standalone HTML/CSS/JS frontend file is included in the repository under <code className="font-mono text-sm text-slate-800">java-bedfinder/</code>. Browse, copy, or download any file below to open it in IntelliJ IDEA.
        </p>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-5">
          {groups.map((group) => (
            <div key={group}>
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 mb-2 px-2">
                <FolderOpen className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>{group}</span>
              </div>
              <div className="space-y-1">
                {PROJECT_FILES.filter((f) => f.group === group).map((file) => {
                  const isActive = file.path === activeFile.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-sm transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-50 text-blue-700 font-medium'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <FileCode2
                        className={`w-4 h-4 shrink-0 ${isActive ? 'text-blue-600' : 'text-slate-400'}`}
                        aria-hidden="true"
                      />
                      <span className="truncate font-mono text-xs">{file.fileName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border-b border-slate-200">
            <div className="min-w-0">
              <div className="font-mono text-xs font-semibold text-slate-900 truncate">
                {activeFile.path}
              </div>
              <div className="text-xs text-slate-500 mt-0.5">{activeFile.note}</div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    Copy
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium whitespace-nowrap cursor-pointer transition-colors"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download
              </button>
            </div>
          </div>

          <div className="bg-slate-950 text-slate-100 p-4 overflow-x-auto max-h-[460px]">
            <pre className="font-mono text-xs leading-relaxed whitespace-pre">
              {activeFile.content}
            </pre>
          </div>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            How to Run in IntelliJ IDEA
          </h3>
          <ol className="mt-4 space-y-3 text-sm text-slate-600 list-decimal list-inside">
            <li>Open the <code className="font-mono text-xs text-slate-800">java-bedfinder</code> folder in IntelliJ IDEA with JDK 17 selected.</li>
            <li>Right-click <code className="font-mono text-xs text-slate-800">pom.xml</code> and choose <strong>Maven → Reload Project</strong> to install Gson.</li>
            <li>Run <code className="font-mono text-xs text-slate-800">BedFinderServer.main()</code> (or run <code className="font-mono text-xs text-slate-800">mvn compile exec:java</code> in the terminal).</li>
            <li>Open <code className="font-mono text-xs text-slate-800">frontend/index.html</code> in your browser to connect to <code className="font-mono text-xs text-slate-800">http://localhost:8080</code>.</li>
          </ol>
          <p className="mt-4 text-xs text-slate-500">
            Note: In this browser preview, BedFinder runs on a matching Express REST server on port 3000 so you can test every feature live right away.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="font-display text-lg font-semibold text-slate-900">
            Suggested Test Cases
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Input</th>
                  <th className="py-2 pr-3 font-medium">Action</th>
                  <th className="py-2 font-medium">Expected Output</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {TEST_CASES.map((tc) => (
                  <tr key={tc.input}>
                    <td className="py-2 pr-3 font-mono whitespace-nowrap">{tc.input}</td>
                    <td className="py-2 pr-3 whitespace-nowrap">{tc.action}</td>
                    <td className="py-2">{tc.expected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
