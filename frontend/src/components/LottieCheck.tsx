import { Lottie } from 'lottie-react';
import check from '../lib/check.json';
import { still } from '../styles/motion';

export default function LottieCheck() {
  return (
    <Lottie
      animationData={check}
      loop={false}
      autoplay={!still()}
      initialSegment={still() ? [44, 45] : undefined}
    />
  );
}
