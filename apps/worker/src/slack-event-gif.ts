/** Fixed, credited GIPHY picks. The URLs never carry event or customer data. */
const GIFS = {
  install: {
    id: 'Jt5kX3vh7JKeVGpidQ',
    alt: 'Chippy the Dog waves hello',
    credit: 'Chippy the Dog',
  },
  trial_started: {
    id: 'XNsVOjepfJPSmz7CAk',
    alt: 'A cartoon rocket takes off',
    credit: 'Nicky Rojo',
  },
  trial_converted: {
    id: 'THgpQqlwPseLk1w2pB',
    alt: 'A spinning Congrats sticker with confetti',
    credit: 'Michael Shillingburg',
  },
  purchase: {
    id: 'THgpQqlwPseLk1w2pB',
    alt: 'A spinning Congrats sticker with confetti',
    credit: 'Michael Shillingburg',
  },
  cancelled: {
    id: '26u3Zl2MQWJl2hf2g',
    alt: 'An illustrated hand waves goodbye',
    credit: 'Denyse',
  },
} as const;

export type SlackEventGif = keyof typeof GIFS;

export function slackGifBlocks(
  event: SlackEventGif,
): Record<string, unknown>[] {
  const { id, alt, credit } = GIFS[event];
  return [
    {
      type: 'image',
      image_url: `https://media.giphy.com/media/${id}/200w.gif`,
      alt_text: alt,
    },
    {
      type: 'context',
      elements: [
        {
          type: 'mrkdwn',
          text: `<https://giphy.com/gifs/${id}|${credit} via GIPHY>`,
        },
      ],
    },
  ];
}
