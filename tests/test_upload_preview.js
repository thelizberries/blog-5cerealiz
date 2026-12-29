const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createPage(postSucceeds) {
    const elements = new Map();
    const document = {
        getElementById(id) {
            if (!elements.has(id)) {
                elements.set(id, {
                    value: '',
                    style: {},
                    classList: { add() {}, remove() {} },
                    addEventListener(event, handler) { this[event] = handler; },
                    removeAttribute(name) { delete this[name]; }
                });
            }
            return elements.get(id);
        }
    };
    class FileReader {
        readAsDataURL() {
            this.result = 'data:image/png;base64,aW1hZ2U=';
            this.onload({ target: this });
        }
    }
    const context = vm.createContext({
        document,
        FileReader,
        console: { error() {} },
        fetch: async (_url, options) => {
            const action = JSON.parse(options.body).action;
            const success = action === 'upload_image' || postSucceeds;
            return {
                ok: success,
                json: async () => ({ success, webpName: 'image.webp', error: 'Errore' })
            };
        }
    });
    const html = fs.readFileSync(path.join(__dirname, '..', 'upload.html'), 'utf8');
    const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
    vm.runInContext(script, context);

    for (const [id, value] of Object.entries({
        title: 'Titolo',
        date: '2026-12-29',
        description: 'Una descrizione sufficientemente lunga per il post di prova.',
        content: 'Contenuto',
        password: 'password'
    })) {
        document.getElementById(id).value = value;
    }
    document.getElementById('image').change({
        target: { files: [{ name: 'image.png', size: 10 }] }
    });

    return { context, document };
}

test('la pubblicazione riuscita rimuove l’immagine dall’anteprima', async () => {
    const { context, document } = createPage(true);
    const image = document.getElementById('previewImage');
    assert.equal(image.style.display, 'block');
    assert.ok(image.src);

    await context.publishPost();

    assert.equal(image.style.display, 'none');
    assert.equal(image.src, undefined);
});

test('un errore di pubblicazione conserva l’immagine nell’anteprima', async () => {
    const { context, document } = createPage(false);
    const image = document.getElementById('previewImage');
    const src = image.src;

    await context.publishPost();

    assert.equal(image.style.display, 'block');
    assert.equal(image.src, src);
});
