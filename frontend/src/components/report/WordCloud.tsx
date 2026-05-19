import { useMemo } from 'react';
import Svg, { Text as SvgText } from 'react-native-svg';
import {
  forceCenter,
  forceCollide,
  forceSimulation,
  forceX,
  forceY,
} from 'd3-force';
import type {
  ReportKeyword,
  WordCloudNode,
  WordCloudProps,
} from '../../types/report';

const CLOUD_WIDTH = 320;
const CLOUD_HEIGHT = 180;
const CENTER_X = CLOUD_WIDTH / 2;
const CENTER_Y = CLOUD_HEIGHT / 2;
const MIN_FONT_SIZE = 14;
const MAX_FONT_SIZE = 40;
const WORD_COLORS = [
  '#74C0FC',
  '#E97773',
  '#5DBB46',
  '#F2C84B',
  '#4F6C7A',
  '#4E94CB',
  '#D94AA5',
  '#F09A2A',
  '#E07A5F',
  '#8AC6E8',
];

function WordCloud({ words }: WordCloudProps) {
  const layout = useMemo(() => createWordLayout(words), [words]);

  if (layout.length === 0) {
    return null;
  }

  return (
    <Svg
      width="100%"
      height={CLOUD_HEIGHT}
      viewBox={`0 0 ${CLOUD_WIDTH} ${CLOUD_HEIGHT}`}
    >
      {layout.map((word) => (
        <SvgText
          key={word.id}
          x={word.x}
          y={word.y}
          fill={word.color}
          fontFamily="NanumSquareRoundOTFEB"
          fontSize={word.fontSize}
          fontWeight="800"
          textAnchor="middle"
        >
          {word.text}
        </SvgText>
      ))}
    </Svg>
  );
}

function createWordLayout(words: ReportKeyword[]) {
  const normalizedWords = words
    .filter(
      (word) =>
        typeof word.keyword === 'string' &&
        word.keyword.length > 0 &&
        Number.isFinite(word.frequency),
    )
    .slice(0, 10);

  if (normalizedWords.length === 0) {
    return [];
  }

  const frequencies = normalizedWords.map((word) => word.frequency);
  const minFrequency = Math.min(...frequencies);
  const maxFrequency = Math.max(...frequencies);
  const sortedWords = [...normalizedWords].sort(
    (first, second) => second.frequency - first.frequency,
  );

  const nodes: WordCloudNode[] = sortedWords.map((word, index) => {
    const fontSize = getFontSize(word.frequency, minFrequency, maxFrequency);
    const width = estimateTextWidth(word.keyword, fontSize);
    const height = fontSize * 1.15;
    const target = getTargetPosition(index, sortedWords.length);

    return {
      id: word.reportKeywordId,
      text: word.keyword,
      value: word.frequency,
      fontSize,
      color: WORD_COLORS[index % WORD_COLORS.length],
      width,
      height,
      x: CENTER_X + target.x * 0.35,
      y: CENTER_Y + target.y * 0.35,
      targetX: CENTER_X + target.x,
      targetY: CENTER_Y + target.y,
    };
  });

  const simulation = forceSimulation(nodes)
    .force('center', forceCenter(CENTER_X, CENTER_Y))
    .force('x', forceX<WordCloudNode>((node) => node.targetX).strength(0.18))
    .force('y', forceY<WordCloudNode>((node) => node.targetY).strength(0.18))
    .force(
      'collide',
      forceCollide<WordCloudNode>((node) =>
        getCollisionRadius(node),
      ).iterations(5),
    )
    .stop();

  for (let tick = 0; tick < 180; tick += 1) {
    simulation.tick();
  }

  return nodes.map((node) => ({
    ...node,
    x: clamp(node.x ?? CENTER_X, node.width / 2, CLOUD_WIDTH - node.width / 2),
    y: clamp(
      node.y ?? CENTER_Y,
      node.height,
      CLOUD_HEIGHT - Math.max(4, node.height * 0.15),
    ),
  }));
}

function getFontSize(
  frequency: number,
  minFrequency: number,
  maxFrequency: number,
) {
  if (minFrequency === maxFrequency) {
    return 20;
  }

  return (
    MIN_FONT_SIZE +
    ((frequency - minFrequency) / (maxFrequency - minFrequency)) *
      (MAX_FONT_SIZE - MIN_FONT_SIZE)
  );
}

function estimateTextWidth(text: string, fontSize: number) {
  const koreanWidthRatio = 0.92;

  return text.length * fontSize * koreanWidthRatio;
}

function getTargetPosition(index: number, total: number) {
  const slots = [
    { x: 0, y: 14 },
    { x: -56, y: -36 },
    { x: 62, y: -36 },
    { x: -82, y: 10 },
    { x: 84, y: 16 },
    { x: -60, y: 50 },
    { x: 10, y: 54 },
    { x: 0, y: -58 },
    { x: 70, y: 54 },
    { x: 78, y: -2 },
  ];

  if (index < slots.length) {
    return slots[index];
  }

  const angle = (index / Math.max(total, 1)) * Math.PI * 2;

  return {
    x: Math.cos(angle) * 80,
    y: Math.sin(angle) * 54,
  };
}

function getCollisionRadius(node: WordCloudNode) {
  return Math.max(node.width / 2, node.height / 2) + 5;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

export default WordCloud;
