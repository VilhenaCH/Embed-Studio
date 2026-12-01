import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareRequest, storeImage } from '../uploads.js';
import { editPayload, getPublishedMessage, parseMessageTarget, readPublished } from '../webhook-message.js';

const webhook = 'https://discord.com/api/webhooks/123456789012345678/token-teste';
const guildId = '111111111111111111';
const channelId = '222222222222222222';
const messageId = '333333333333333333';
const oldA = { id: '444444444444444444', filename: 'capa.gif' };
const oldB = { id: '555555555555555555', filename: 'mapa.png' };
const standalone = { id: '666666666666666666', filename: 'anotacoes.txt' };
for (const item of [oldA, oldB, standalone]) {
  item.url = 'https://cdn.discordapp.com/attachments/' + channelId + '/' + item.id + '/' + item.filename + '?ex=abc&is=def&hm=ghi';
}
const responseMessage = {
  id: messageId, channel_id: channelId, content: 'Sessão amanhã.', webhook_id: '123456789012345678',
  author: { id: '123456789012345678', username: 'Arquivo da mesa' },
  embeds: [{ title: 'Aviso', color: 0x42a58c, image: { url: oldA.url }, thumbnail: { url: oldB.url } }],
  attachments: [oldA, oldB, standalone],
  components: [{ type: 1, components: [{ type: 2, style: 5, label: 'Ficha', url: 'https://exemplo.test' }] }],
};

test('message links identify the message and supply a possible topic without accepting external URLs', () => {
  const link = 'https://discord.com/channels/' + guildId + '/' + channelId + '/' + messageId;
  assert.deepEqual(parseMessageTarget(link), { id: messageId, channel: channelId, thread: '', link });
  assert.equal(parseMessageTarget(messageId, channelId).thread, channelId);
  assert.throws(() => parseMessageTarget(link.replace('discord.com', 'discord.com.exemplo.test')), /Discord/);
});

test('loading tries the link channel as a thread only if the message is not found directly', async () => {
  const target = parseMessageTarget('https://discord.com/channels/' + guildId + '/' + channelId + '/' + messageId);
  const urls = [];
  const result = await getPublishedMessage(webhook, target, { fetcher: async url => {
    urls.push(String(url));
    return urls.length === 1
      ? new Response('{}', { status: 404 })
      : Response.json(responseMessage);
  } });
  assert.deepEqual(urls, [
    webhook + '/messages/' + messageId,
    webhook + '/messages/' + messageId + '?thread_id=' + channelId,
  ]);
  assert.equal(result.target.thread, channelId);
  assert.equal(result.message.embeds[0].title, 'Aviso');
});

test('editing content clears removed buttons and preserves unchanged attachments without reuploading them', () => {
  const post = readPublished(responseMessage, parseMessageTarget(messageId));
  post.message.content = '';
  post.message.buttons = [];
  const body = editPayload(post.message, post);
  assert.equal(body.content, '');
  assert.deepEqual(body.components, []);
  assert.deepEqual(body.attachments, [oldA, oldB, standalone].map(({ id }) => ({ id })));
  assert.equal(body.embeds[0].image.url, oldA.url.split('?')[0]);
  assert.equal(body.username, undefined);
  assert.deepEqual(body.allowed_mentions, { parse: [] });
});

test('editing a GIF retains the other original attachments and sends the new file in the same PATCH body', async () => {
  const post = readPublished(responseMessage, parseMessageTarget(messageId));
  const gif = Buffer.from('R0lGODlhAQABAIABAP///wAAACwAAAAAAQABAAACAkQBADs=', 'base64');
  post.message.embeds[0].image.url = (await storeImage(new File([gif], 'nova.gif', { type: 'image/gif' }))).url;
  const request = prepareRequest(editPayload(post.message, post));
  const body = JSON.parse(request.body.get('payload_json'));
  assert.deepEqual(body.attachments.slice(0, 2), [{ id: oldB.id }, { id: standalone.id }]);
  assert.equal(body.attachments[2].id, 0);
  assert.equal(body.embeds[0].image.url, post.message.embeds[0].image.url);
  assert.equal(request.body.get('files[0]').type, 'image/gif');
});

test('unsupported interactive components are left alone during edits', () => {
  const post = readPublished({
    ...responseMessage, components: [{ type: 1, components: [{ type: 2, style: 1, custom_id: 'acao' }] }],
  }, parseMessageTarget(messageId));
  assert.equal(post.componentsEditable, false);
  assert.equal(editPayload(post.message, post).components, undefined);
});
