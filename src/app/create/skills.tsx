import { StepChoices } from '@/creator/StepChoices';
import { StepScreen } from '@/creator/StepScreen';

export default function SkillsStep() {
  return (
    <StepScreen step="skills" title="Skills" subtitle="What you're trained in. Skills you already have from your race or background are marked.">
      <StepChoices step="skills" />
    </StepScreen>
  );
}
