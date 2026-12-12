function syncfs (b) {
    return new Promise((resolve, reject) => 
        pyodide.FS.syncfs(b, (err) => {
            if (err !== null && err !== undefined)
                reject(err);
            else
                resolve();
        })
    );
}
window.syncfs = syncfs; // Used by Python Code

function mkdirp (path) {
    try {
        pyodide.FS.stat(path);
    } catch (e) {
        pyodide.FS.mkdir(path);
    }
}

async function ls (path) {
    const listdir = pyodide.runPython(`
    import os
    os.listdir
    `);
    const fileList = await listdir(path);
    const files = fileList.toJs();
    fileList.destroy();
    return files;
}
//window.ls=ls;

const statusElement = document.getElementById("pyodide-status");
const output = document.getElementById("pyodide-output");
const input = document.getElementById("pyodide-input");
const error = document.getElementById("pyodide-error");
const restart = document.getElementById("restart-game");

output.value = '';
input.value = '';

try {
    const pyodide = await loadPyodide();
    window.pyodide = pyodide;
    
    mkdirp("/mnt");
    mkdirp("/modules")
    pyodide.FS.mount(pyodide.FS.filesystems.IDBFS, {}, "/mnt");

    await syncfs(true);

    mkdirp("/mnt/saves");

    const response = await fetch("adventure.tar.gz");
    const buffer = await response.arrayBuffer();
    await pyodide.unpackArchive(buffer, "gztar", { extractDir: "/modules" });

    statusElement.textContent = "";
} catch (error) {
    statusElement.textContent = "加载失败。";
    console.error("Failed to load", error);
    throw error;
}

const stdoutf = (text) => {
    output.value += text + '\n';
    output.scrollTop = output.scrollHeight;
};

const stdinf = () => {
    return new Promise((resolve, reject) => {
        const f = () => {
            try {
                if (input_lines.length > 0)
                    resolve(input_lines.shift())
                else
                    setTimeout(f, 200);
            } catch (e) {
                reject(e);
            }
        }
        f();
    });
};

pyodide.setStdout({
    batched: stdoutf
});

window.input_lines = [];

input.addEventListener("keydown", async (event) => {
    if (event.key === "Enter") {
        event.preventDefault();
        const value = input.value;
        input.value = '';
        if (typeof put_queue !== 'undefined') {
            await put_queue(value);
        } else {
            input_lines.push(value);
        }
    }
});

restart.addEventListener("click", async (event) => {
    event.preventDefault();
    await game();
});

window.datafile = localStorage.getItem('datafile') || 'lowercase.dat';

document.getElementById('language-' + window.datafile.split('.')[0]).checked = true;

document.querySelectorAll('input[name="language"]').forEach(r => {
    r.addEventListener('change', e => {
        const lang = e.target.value;
        if (lang === 'uppercase') {
            window.datafile = 'uppercase.dat';
        } else if (lang === 'zhcn') {
            window.datafile = 'zhcn.dat';
        } else if (lang === 'lowercase') {
            window.datafile = 'lowercase.dat';
        }
        localStorage.setItem('datafile', window.datafile);
    });
});

async function game() {
    input.hidden = false;
    statusElement.hidden = true;
    error.hidden = true;
    restart.hidden = true;
    output.value = '';
    
    try {
        const mainFn = await pyodide.runPythonAsync(`
        import os
        import sys
        sys.path.append("/modules")
        import adventure.__main__
        adventure.__main__.main
        `);
        let file = null;
        output.value = '';
        while (1) {
            let line = "SAVES:";
            const files = await ls("/mnt/saves");
            if (files.length === 0) break;
            for (const f of files) {
                line += f.padStart(8, " ");
            }
            stdoutf(line);
            stdoutf("");
            stdoutf(`ENTER "resume SAVEFILE" TO RESUME A GAME, OR PRESS ENTER TO START A NEW GAME.`);
            stdoutf("");
            stdoutf(`ENTER "remove SAVEFILE" TO REMOVE A SAVE FILE.`);
            stdoutf("");
            line = await stdinf();
            stdoutf(`> ${line}`);
            if (line === "") {
                file = null;
                break;
            }
            const words = line.split(/\s+/);
            if (words.length !== 2) {
                stdoutf("INVALID COMMAND.");
                stdoutf("");
                continue;
            }
            const [command, chosenFile] = words;
            if (command === "remove") {
                try {
                    pyodide.FS.unlink(`/mnt/saves/${chosenFile}`);
                    stdoutf(`SAVE FILE ${chosenFile} REMOVED.`);
                    stdoutf("");
                    continue;
                } catch (e) {
                    stdoutf(`SAVE FILE ${chosenFile} NOT FOUND.`);
                    stdoutf("");
                }
                continue;
            } else if (command !== "resume") {
                stdoutf("INVALID COMMAND.");
                stdoutf("");
                continue;
            }
            let has = false;
            for (const f of files) {
                if (chosenFile === f) {
                    has = true;
                    break;
                }
            }
            if (!has) {
                stdoutf("THIS SAVE IS NOT FOUND.");
                stdout("");
            } else {
                file = chosenFile;
                break;
            }
        }
        await syncfs(false);

        pyodide.FS.chdir("/mnt/saves");
        await mainFn(file);

    } catch (e) {
        input.hidden = true;
        statusElement.textContent = "出错了!";
        statusElement.hidden = false;
        error.textContent = e.message;
        error.hidden = false;
        restart.hidden = false;
        console.log(e);
        throw error;
    }
    restart.hidden = false;
}

await game();
