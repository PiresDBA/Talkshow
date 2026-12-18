import test from 'node:test';
import assert from 'node:assert/strict';
import { GUESTS, getGuestById } from '../data/guests';
import {
  buildGuestSystemInstruction,
  createCustomGuestProfile,
  createEpisodeRecord,
  createInitialMessages,
  filterGuests,
  normalizePodcastTurns,
  normalizeSearchText,
  parseAudienceCue,
  readApiJson,
  sanitizeCustomGuestPayload,
  splitSubtitlesForVideo,
  validateCustomGuestDraft,
  validateQuestion,
} from './talkshow';

test('guest catalog contains all requested historical and literary figures', () => {
  const requiredIds = [
    'santos-dumont',
    'dom-pedro-i',
    'dom-quixote',
    'maria-de-nazare',
    'jose-de-nazare',
    'cleopatra',
    'albert-einstein',
    'galileu-galilei',
    'platao',
    'socrates',
    'richard-bach',
    'antonio-vivaldi',
    'leonardo-da-vinci',
    'princesa-isabel',
    'princesa-diana',
    'rainha-elizabeth-i',
    'josef-stalin',
    'adolf-hitler',
  ];

  for (const id of requiredIds) {
    const guest = getGuestById(id);
    assert.ok(guest, `Expected guest "${id}" to exist in catalog`);
    assert.ok(guest.mainTheme.trim().length > 10, `Expected guest "${id}" to define a mainTheme`);
  }

  const themeMatch = filterGuests(GUESTS, 'todos', 'terraplanismo');
  assert.equal(themeMatch.length, 1);
  assert.equal(themeMatch[0].id, 'galileu-galilei');
});

test('filterGuests handles accent-insensitive search and category filtering', () => {
  assert.equal(normalizeSearchText('Cleópatra'), 'cleopatra');

  const cleoResults = filterGuests(GUESTS, 'todos', 'cleopatra');
  assert.equal(cleoResults.length, 1);
  assert.equal(cleoResults[0].id, 'cleopatra');

  const brazilFaith = filterGuests(GUESTS, 'brasil_fe', '');
  assert.ok(brazilFaith.some((g) => g.id === 'santos-dumont'));
  assert.ok(brazilFaith.some((g) => g.id === 'dom-pedro-i'));
  assert.ok(brazilFaith.some((g) => g.id === 'maria-de-nazare'));
  assert.ok(brazilFaith.some((g) => g.id === 'jose-de-nazare'));

  const darkFigures = filterGuests(GUESTS, 'sombrio', '');
  assert.equal(darkFigures.length, 2);
});

test('validateQuestion rejects empty, too-short, and overly long inputs', () => {
  assert.equal(validateQuestion('').valid, false);
  assert.equal(validateQuestion('   ').valid, false);
  assert.equal(validateQuestion('oi').valid, false);
  assert.equal(validateQuestion('a'.repeat(801)).valid, false);
  assert.equal(
    validateQuestion('Aí mano Einstein, o que tu acha da inteligência artificial hoje?').valid,
    true
  );
});

test('parseAudienceCue extracts studio reaction tag and hides partial streaming brackets', () => {
  const parsed = parseAudienceCue('[PLATEIA: risos e aplausos]\nOra, que pergunta fascinante!');
  assert.equal(parsed.cue, 'risos e aplausos');
  assert.equal(parsed.cleanText, 'Ora, que pergunta fascinante!');

  const streamingPartial = parseAudienceCue('[PLATEIA: risos');
  assert.equal(streamingPartial.cue, null);
  assert.equal(streamingPartial.cleanText, '');

  const plain = parseAudienceCue('Resposta direta sem colchetes.');
  assert.equal(plain.cue, null);
  assert.equal(plain.cleanText, 'Resposta direta sem colchetes.');
});

test('buildGuestSystemInstruction preserves contrast rule and enforces dark figure guardrails', () => {
  const einstein = getGuestById('albert-einstein')!;
  const einsteinPrompt = buildGuestSystemInstruction(einstein, 'nerd');
  assert.match(einsteinPrompt, /CONTRASTE FUNDAMENTAL/);
  assert.match(einsteinPrompt, /ZERO BAJULAÇÃO/);
  assert.match(einsteinPrompt, /Nerdão Raiz/);
  assert.doesNotMatch(einsteinPrompt, /ENQUADRAMENTO DRAMÁTICO E LIMITE DE SEGURANÇA/);

  const hitler = getGuestById('adolf-hitler')!;
  const hitlerPrompt = buildGuestSystemInstruction(hitler, 'polemica');
  assert.match(hitlerPrompt, /ENQUADRAMENTO DRAMÁTICO E LIMITE DE SEGURANÇA/);
  assert.match(hitlerPrompt, /discurso de ódio/);
});

test('createEpisodeRecord captures headline from first host question', () => {
  const dumont = getGuestById('santos-dumont')!;
  const initial = createInitialMessages(dumont);
  const episode = createEpisodeRecord(dumont, [
    ...initial,
    {
      id: 'h1',
      role: 'host',
      text: 'Aí mano, tu tá ligado que hoje tem drone entregando comida?',
      timestamp: new Date().toISOString(),
    },
  ]);

  assert.equal(episode.guestId, 'santos-dumont');
  assert.equal(episode.messages.length, 2);
  assert.match(episode.headline, /drone entregando comida/);
});

test('validateCustomGuestDraft and createCustomGuestProfile build valid custom guests', () => {
  assert.equal(validateCustomGuestDraft({ name: '' }).valid, false);
  assert.equal(
    validateCustomGuestDraft({
      name: 'Nikola Tesla',
      title: 'Inventor da Corrente Alternada',
      era: '1856–1943',
      summary: 'Engenheiro elétrico visionário que idealizou energia sem fio.',
      mainTheme: 'Carros elétricos, Wi-Fi e energia limpa no século XXI',
    }).valid,
    true
  );

  const tesla = createCustomGuestProfile({
    name: 'Nikola Tesla',
    title: 'Inventor da Corrente Alternada',
    era: '1856–1943',
    origin: 'Sérvia / EUA',
    category: 'genios',
    summary: 'Engenheiro elétrico visionário que idealizou energia sem fio e iluminou o mundo moderno.',
    mainTheme: 'Carros elétricos, Wi-Fi e energia limpa no século XXI',
    intellectualStyle: 'Eletrizante, perfeccionista e bem-humorado com rivalidades tecnológicas.',
    personaDirective: 'Você é Nikola Tesla. Fale com precisão elétrica e elegância.',
    openingLine: 'Boa noite! Que belo estúdio repleto de corrente alternada!',
    openingAudienceCue: 'aplausos eletrizantes',
    starterQuestions: [],
    ttsVoice: 'Charon',
    ttsStyle: 'Voz grave, elegante e cheia de entusiasmo científico.',
  });

  assert.ok(tesla.id.startsWith('custom-nikola-tesla-'));
  assert.equal(tesla.monogram, 'NT');
  assert.equal(tesla.isCustom, true);
  assert.equal(tesla.starterQuestions.length, 3);

  const sanitized = sanitizeCustomGuestPayload(tesla);
  assert.ok(sanitized);
  assert.equal(sanitized?.name, 'Nikola Tesla');
  assert.equal(sanitized?.ttsVoice, 'Charon');
});

test('normalizePodcastTurns cleans audience tags and drops invalid items', () => {
  const cleo = getGuestById('cleopatra')!;
  const turns = normalizePodcastTurns(
    [
      { role: 'host', text: 'Aí rainha, tu tá ligada que hoje o marketing é tudo no Reels?' },
      {
        role: 'guest',
        text: '[PLATEIA: risos no estúdio]\nMeu caro, eu dominei o marketing do Mediterrâneo sem precisar de algoritmo.',
      },
      { role: 'guest', text: '' },
    ],
    cleo
  );

  assert.equal(turns.length, 2);
  assert.equal(turns[0].role, 'host');
  assert.equal(turns[1].role, 'guest');
  assert.equal(turns[1].audienceCue, 'risos no estúdio');
  assert.doesNotMatch(turns[1].text, /\[PLATEIA:/);
});

test('splitSubtitlesForVideo splits long utterances into readable broadcast chunks', () => {
  const chunks = splitSubtitlesForVideo(
    'Aí mano Einstein, você tá ligado que hoje em dia a inteligência artificial tá escrevendo código, fazendo música e até gerando vídeo realista na internet né?',
    60
  );
  assert.ok(chunks.length >= 3);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 60, `Expected chunk length <= 60, got ${chunk.length}`);
  }
});

test('buildGuestSystemInstruction injects strict era accuracy and custom negative prompt rules', () => {
  const cleo = getGuestById('cleopatra')!;
  const prompt = buildGuestSystemInstruction(cleo, 'polemica', {
    strictEraAccuracy: true,
    negativePrompt: 'Não fale a palavra algoritmo nem mencione TikTok.',
  });
  assert.match(prompt, /FIDELIDADE HISTÓRICA E VOCABULÁRIO DA ÉPOCA/);
  assert.match(prompt, /PROMPT NEGATIVO E CORREÇÕES DA DIREÇÃO/);
  assert.match(prompt, /Não fale a palavra algoritmo/);
  assert.match(prompt, /\[EMOCAO:/);
});

test('parseAudienceCue extracts both audience reaction and vocal emotion tags cleanly', () => {
  const parsed = parseAudienceCue(
    '[PLATEIA: silêncio tenso no estúdio]\n[EMOCAO: indignado e acelerado]\nIsso é uma afronta!'
  );
  assert.equal(parsed.cue, 'silêncio tenso no estúdio');
  assert.equal(parsed.emotion, 'indignado e acelerado');
  assert.equal(parsed.cleanText, 'Isso é uma afronta!');

  const streamingPartial = parseAudienceCue('[PLATEIA: aplausos]\n[EMOCAO: eufór');
  assert.equal(streamingPartial.cue, 'aplausos');
  assert.equal(streamingPartial.emotion, null);
  assert.equal(streamingPartial.cleanText, '');
});

test('readApiJson turns HTML gateway error pages into friendly Portuguese errors', async () => {
  const htmlResponse = new Response('<html><h1>502 Bad Gateway</h1></html>', {
    status: 502,
    headers: { 'Content-Type': 'text/html' },
  });
  await assert.rejects(() => readApiJson(htmlResponse), /oscilou|reiniciou/i);
});



