import { LottieLight } from 'lottie-react';
import check from '../lib/check.json';

export default function LottieCheck() {
  return <LottieLight src={check} autoplay loop={false} className="size-full" />;
}
