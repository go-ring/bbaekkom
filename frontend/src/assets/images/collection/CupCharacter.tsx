import Svg, { Circle, Ellipse, Line, Path, Rect } from 'react-native-svg';

type CupCharacterProps = {
  size?: number;
};

function CupCharacter({ size = 112 }: CupCharacterProps) {
  return (
    <Svg width={size} height={size} viewBox="0 0 112 112" fill="none">
      <Ellipse cx={56} cy={93} rx={28} ry={6} fill="#000000" opacity={0.08} />
      <Path
        d="M31 32H81L76 83C75 91 68 97 60 97H52C44 97 37 91 36 83L31 32Z"
        fill="#BCEBFF"
        stroke="#6D9AC0"
        strokeWidth={3}
      />
      <Ellipse
        cx={56}
        cy={32}
        rx={26}
        ry={8}
        fill="#F5FDFF"
        stroke="#6D9AC0"
        strokeWidth={3}
      />
      <Path
        d="M31 45C38 49 74 49 81 45"
        stroke="#6D9AC0"
        strokeWidth={2}
        opacity={0.45}
      />
      <Line x1={45} y1={94} x2={42} y2={103} stroke="#6D9AC0" strokeWidth={3} />
      <Line x1={67} y1={94} x2={70} y2={103} stroke="#6D9AC0" strokeWidth={3} />
      <Path
        d="M35 62C24 62 22 73 32 76"
        stroke="#6D9AC0"
        strokeLinecap="round"
        strokeWidth={3}
      />
      <Path
        d="M77 62C88 62 90 73 80 76"
        stroke="#6D9AC0"
        strokeLinecap="round"
        strokeWidth={3}
      />
      <Circle cx={47} cy={65} r={3} fill="#2E4153" />
      <Circle cx={65} cy={65} r={3} fill="#2E4153" />
      <Path
        d="M51 74C54 77 58 77 61 74"
        stroke="#2E4153"
        strokeLinecap="round"
        strokeWidth={2.5}
      />
      <Circle cx={41} cy={73} r={3} fill="#FF9AA9" opacity={0.8} />
      <Circle cx={71} cy={73} r={3} fill="#FF9AA9" opacity={0.8} />
      <Rect
        x={45}
        y={39}
        width={5}
        height={5}
        rx={2.5}
        fill="#FFFFFF"
        opacity={0.7}
      />
      <Rect
        x={61}
        y={48}
        width={4}
        height={4}
        rx={2}
        fill="#FFFFFF"
        opacity={0.6}
      />
    </Svg>
  );
}

export default CupCharacter;
