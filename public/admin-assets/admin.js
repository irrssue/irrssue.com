/* Admin conveniences on top of plain forms: confirm before deleting, the
   post editor's preview, address and image uploads, Ctrl+S, and a warning
   before leaving unsaved changes. Every page still works without this. */
(function () {
    'use strict';

    // ── Confirm destructive buttons ─────────────────────
    document.querySelectorAll('form[data-confirm]').forEach(function (form) {
        form.addEventListener('submit', function (event) {
            if (!window.confirm(form.getAttribute('data-confirm'))) event.preventDefault();
        });
    });
    document.querySelectorAll('button[value="delete"]').forEach(function (button) {
        if (button.closest('form[data-confirm]')) return;
        button.addEventListener('click', function (event) {
            if (!window.confirm('Delete this for good?')) event.preventDefault();
        });
    });

    // ── Uploads ─────────────────────────────────────────
    function upload(file, onStatus) {
        var data = new FormData();
        data.append('file', file, file.name);
        onStatus('Uploading ' + file.name + '…');
        return fetch('/admin/api/upload/', { method: 'POST', body: data, credentials: 'same-origin' })
            .then(function (res) {
                return res.json().catch(function () { return {}; }).then(function (body) {
                    if (!res.ok || !body.url) throw new Error(body.error || 'Upload failed.');
                    onStatus('Uploaded.');
                    return body.url;
                });
            })
            .catch(function (error) {
                onStatus(error.message || 'Upload failed.');
                throw error;
            });
    }

    function pickFile(accept) {
        return new Promise(function (resolve) {
            var input = document.createElement('input');
            input.type = 'file';
            input.accept = accept || 'image/*';
            input.addEventListener('change', function () { resolve(input.files[0] || null); });
            input.click();
        });
    }

    // Image fields outside the editor (projects, gems) get an upload button.
    document.querySelectorAll('[data-image-field]').forEach(function (field) {
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'link-button small';
        button.textContent = 'Upload a file';
        var status = document.createElement('span');
        status.className = 'muted small';
        field.insertAdjacentElement('afterend', status);
        field.insertAdjacentElement('afterend', button);
        button.addEventListener('click', function () {
            pickFile('image/*,video/*').then(function (file) {
                if (!file) return;
                var form = field.form;
                var filled = form && form.elements.namedItem('camera') ? fillFromPhoto(file, form) : Promise.resolve(null);
                upload(file, function (s) { status.textContent = ' ' + s; }).then(function (url) {
                    field.value = url;
                    filled.then(function (note) { if (note) status.textContent += ' ' + note; });
                }, function () {});
            });
        });
    });

    // ── Camera details from a photo's own EXIF ──────────
    // Gems: the camera, lens, ISO, aperture, shutter and date a photo was
    // taken are read from the file itself and put in the boxes left empty.
    function fillFromPhoto(file, form) {
        if (!/^image\//.test(file.type) || !window.DataView || !file.slice) return Promise.resolve(null);
        return file.slice(0, 1024 * 1024).arrayBuffer().then(function (buf) {
            var exif = readExif(new DataView(buf));
            if (!exif) return 'No camera details in this file.';
            var found = cameraDetails(exif);
            var put = 0;
            Object.keys(found).forEach(function (name) {
                var box = form.elements.namedItem(name);
                if (box && found[name] && !box.value.trim()) { box.value = found[name]; put++; }
            });
            return put ? 'Camera details filled from the photo.' : null;
        }).catch(function () { return null; });
    }

    function readExif(view) {
        // Find the "Exif\0\0" mark (JPEG APP1, and most HEIC/AVIF/WebP files).
        var n = view.byteLength - 14;
        for (var i = 0; i < n; i++) {
            if (view.getUint32(i) === 0x45786966 && view.getUint16(i + 4) === 0) {
                var t = i + 6;
                var order = view.getUint16(t);
                if (order !== 0x4949 && order !== 0x4d4d) continue;
                var le = order === 0x4949;
                if (view.getUint16(t + 2, le) !== 42) continue;
                try { return readTiff(view, t, le); } catch (e) { return null; }
            }
        }
        return null;
    }

    function readTiff(view, t, le) {
        var tags = {};
        function ascii(at, count) {
            var s = '';
            for (var k = 0; k < count; k++) { var c = view.getUint8(at + k); if (!c) break; s += String.fromCharCode(c); }
            return s.trim();
        }
        function readIfd(offset) {
            var at = t + offset, count = view.getUint16(at, le);
            for (var k = 0; k < count; k++) {
                var e = at + 2 + k * 12, tag = view.getUint16(e, le), type = view.getUint16(e + 2, le);
                var num = view.getUint32(e + 4, le), val = e + 8;
                var size = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }[type] || 1;
                if (size * num > 4) val = t + view.getUint32(val, le);
                if (type === 2) tags[tag] = ascii(val, num);
                else if (type === 3) tags[tag] = view.getUint16(val, le);
                else if (type === 4 || type === 9) tags[tag] = view.getUint32(val, le);
                else if (type === 5 || type === 10) {
                    var d = view.getUint32(val + 4, le);
                    tags[tag] = d ? view.getUint32(val, le) / d : 0;
                }
            }
        }
        readIfd(view.getUint32(t + 4, le));
        if (tags[0x8769]) readIfd(tags[0x8769]);
        return tags;
    }

    function cameraDetails(x) {
        var make = (x[0x010f] || '').replace(/\s+(corporation|corp\.?|co\.?,? ?ltd\.?|imaging.*)$/i, '').trim();
        var model = x[0x0110] || '';
        var camera = model;
        if (make && model && model.toLowerCase().indexOf(make.toLowerCase()) === -1 && !/^apple$/i.test(make)) {
            camera = make.charAt(0).toUpperCase() + make.slice(1).toLowerCase() + ' ' + model;
        }
        var round = function (v, p) { return String(Math.round(v * p) / p); };
        var lensModel = x[0xa434] || '';
        var phoneLens = /camera|^iphone|^pixel|^galaxy/i.test(lensModel);
        var lens = '';
        if (lensModel && !phoneLens) lens = lensModel;
        else if (x[0xa405]) lens = x[0xa405] + 'mm';
        else if (x[0x920a]) lens = round(x[0x920a], 10) + 'mm';
        var t = x[0x829a];
        var shutter = !t ? '' : t >= 1 ? round(t, 10) + 's' : '1/' + Math.round(1 / t) + 's';
        var iso = x[0x8827] || x[0x8833] || '';
        var date = /^(\d{4}):(\d{2}):(\d{2})/.exec(x[0x9003] || x[0x9004] || x[0x0132] || '');
        return {
            camera: camera,
            lens: lens,
            iso: iso ? String(iso) : '',
            aperture: x[0x829d] ? 'f/' + round(x[0x829d], 100) : '',
            shutter: shutter,
            taken: date && date[1] !== '0000' ? date[1] + '-' + date[2] + '-' + date[3] : ''
        };
    }

    // ── Post editor ─────────────────────────────────────
    var editor = document.querySelector('[data-editor]');
    if (!editor) return;

    var title = editor.querySelector('[data-title]');
    var slug = editor.querySelector('[data-slug]');
    var body = editor.querySelector('[data-body]');
    var preview = editor.querySelector('[data-preview]');
    var tabs = editor.querySelector('[data-tabs]');
    var status = editor.querySelector('[data-upload-status]');
    var cover = editor.querySelector('[data-cover]');
    var coverButton = editor.querySelector('[data-upload="cover"]');
    var dirty = false;
    var submitting = false;

    tabs.hidden = false;
    coverButton.hidden = false;

    // Address from the title, until the address is typed by hand.
    function slugify(text) {
        return text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
            .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
    }
    var slugTouched = !editor.hasAttribute('data-new') || slug.value !== '';
    slug.addEventListener('input', function () { slugTouched = slug.value !== ''; });
    title.addEventListener('input', function () {
        if (!slugTouched) slug.value = slugify(title.value);
    });

    // Write / Preview tabs.
    var previewTimer;
    function showPreview(on) {
        tabs.querySelectorAll('[role="tab"]').forEach(function (tab) {
            tab.setAttribute('aria-selected', String((tab.getAttribute('data-tab') === 'preview') === on));
        });
        body.closest('.field').hidden = on;
        preview.hidden = !on;
        if (on) renderPreview();
    }
    function renderPreview() {
        preview.setAttribute('aria-busy', 'true');
        fetch('/admin/api/preview/', { method: 'POST', body: body.value, credentials: 'same-origin', headers: { 'Content-Type': 'text/plain' } })
            .then(function (res) { return res.ok ? res.text() : Promise.reject(); })
            .then(function (html) {
                preview.innerHTML = html.trim() || '<p class="muted">Nothing to preview yet.</p>';
            }, function () {
                preview.textContent = 'The preview could not load. Are you still signed in?';
            })
            .then(function () { preview.removeAttribute('aria-busy'); });
    }
    tabs.addEventListener('click', function (event) {
        var tab = event.target.closest('[role="tab"]');
        if (tab) showPreview(tab.getAttribute('data-tab') === 'preview');
    });
    body.addEventListener('input', function () {
        if (preview.hidden) return;
        clearTimeout(previewTimer);
        previewTimer = setTimeout(renderPreview, 300);
    });

    // Images into the text: button, drag and drop, or paste.
    function insertAtCursor(text) {
        var start = body.selectionStart;
        var end = body.selectionEnd;
        var before = body.value.slice(0, start);
        var pad = before && !/\n\n$/.test(before) ? (/\n$/.test(before) ? '\n' : '\n\n') : '';
        body.setRangeText(pad + text + '\n', start, end, 'end');
        body.dispatchEvent(new Event('input', { bubbles: true }));
        body.focus();
    }
    function markdownFor(file, url) {
        var name = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
        return /^video\//.test(file.type) ? '[' + name + '](' + url + ')' : '![' + name + '](' + url + ')';
    }
    function uploadInto(files) {
        Array.prototype.forEach.call(files, function (file) {
            upload(file, function (s) { status.textContent = s; }).then(function (url) {
                insertAtCursor(markdownFor(file, url));
            }, function () {});
        });
    }
    editor.querySelector('[data-upload="body"]').addEventListener('click', function () {
        pickFile('image/*,video/*').then(function (file) { if (file) uploadInto([file]); });
    });
    coverButton.addEventListener('click', function () {
        pickFile('image/*').then(function (file) {
            if (!file) return;
            upload(file, function (s) { status.textContent = s; }).then(function (url) {
                cover.value = url;
                dirty = true;
            }, function () {});
        });
    });
    body.addEventListener('dragover', function (event) {
        if (event.dataTransfer && Array.prototype.indexOf.call(event.dataTransfer.types, 'Files') >= 0) {
            event.preventDefault();
            body.classList.add('is-dropping');
        }
    });
    body.addEventListener('dragleave', function () { body.classList.remove('is-dropping'); });
    body.addEventListener('drop', function (event) {
        body.classList.remove('is-dropping');
        if (!event.dataTransfer || !event.dataTransfer.files.length) return;
        event.preventDefault();
        uploadInto(event.dataTransfer.files);
    });
    body.addEventListener('paste', function (event) {
        var files = event.clipboardData && event.clipboardData.files;
        if (files && files.length) {
            event.preventDefault();
            uploadInto(files);
        }
    });

    // Tab inserts spaces in the text instead of leaving the field.
    body.addEventListener('keydown', function (event) {
        if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.metaKey) {
            event.preventDefault();
            body.setRangeText('    ', body.selectionStart, body.selectionEnd, 'end');
            body.dispatchEvent(new Event('input', { bubbles: true }));
        }
    });

    // Enter in a one-line field does not submit (no accidental publishing).
    editor.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' && event.target.tagName === 'INPUT') event.preventDefault();
    });

    // Ctrl+S / Cmd+S saves with the page's main button.
    document.addEventListener('keydown', function (event) {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
            event.preventDefault();
            var primary = editor.querySelector('[data-primary]');
            if (primary) editor.requestSubmit(primary);
        }
    });

    // Warn before leaving with unsaved changes.
    editor.addEventListener('input', function () { dirty = true; });
    editor.addEventListener('submit', function () { submitting = true; });
    window.addEventListener('beforeunload', function (event) {
        if (dirty && !submitting) {
            event.preventDefault();
            event.returnValue = '';
        }
    });
})();
