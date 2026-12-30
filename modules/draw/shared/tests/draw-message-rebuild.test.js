import assert from 'node:assert/strict';
import test from 'node:test';
import { fixture } from './helpers/draw-journey.js';

async function createFixture(t, managed) {
    const calls = { format: [], update: [], events: [] };
    globalThis.__drawRebuildCalls = calls;
    const h = await fixture(['stale'], {
        stubs: {
            'environment.js': `export const isTauriTavernChatSurfaceManaged=()=>${managed};`,
            'script.js': `
                export const messageFormatting=(text)=>{
                    globalThis.__drawRebuildCalls.format.push(text);
                    return '<p>formatted:'+text+'</p><pre><code>kept</code></pre>';
                };
                export const updateMessageBlock=(messageId,message,options)=>{
                    globalThis.__drawRebuildCalls.update.push([messageId,message,options]);
                    document.querySelector('.mes[mesid="'+messageId+'"] .mes_text').innerHTML =
                        '<p>host:'+message.mes+'</p><pre><code>kept</code></pre>';
                };
            `,
        },
    });
    h.ctx.eventSource = { emit: async (...args) => { calls.events.push(args); } };
    t.after(h.stop);
    return { h, calls };
}

test('managed ChatSurface rebuilds through the host content transaction', async t => {
    const { h, calls } = await createFixture(t, true);

    const rebuilt = await h.api.syncRenderedMessageFromState(0, {
        chatId: h.ctx.chatId,
        expectedMessage: h.messages[0],
    });

    assert.equal(rebuilt, true);
    assert.equal(calls.update.length, 1);
    assert.equal(calls.update[0][0], 0);
    assert.equal(calls.update[0][1], h.messages[0]);
    assert.deepEqual(calls.update[0][2], { rerenderMessage: true });
    assert.equal(calls.format.length, 0);
    assert.match(h.body(0).innerHTML, /host:stale/);
    assert.deepEqual(calls.events, [['MESSAGE_UPDATED', 0]]);
});

test('SillyTavern and non-virtualized TauriTavern keep the direct rebuild path', async t => {
    const { h, calls } = await createFixture(t, false);

    const rebuilt = await h.api.syncRenderedMessageFromState(0, {
        chatId: h.ctx.chatId,
        expectedMessage: h.messages[0],
    });

    assert.equal(rebuilt, true);
    assert.equal(calls.update.length, 0);
    assert.equal(calls.format.length, 1);
    assert.match(h.body(0).innerHTML, /formatted:stale/);
    assert.deepEqual(calls.events, [['MESSAGE_UPDATED', 0]]);
});
