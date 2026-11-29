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
                upload(file, function (s) { status.textContent = ' ' + s; }).then(function (url) {
                    field.value = url;
                }, function () {});
            });
        });
    });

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
