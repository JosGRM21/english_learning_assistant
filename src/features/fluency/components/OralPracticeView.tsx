import { useEffect, useState } from 'react';
import { BookmarkPlus, RefreshCw } from 'lucide-react';
import { Button } from '@/shared/ui/Button';
import { SegmentedControl } from '@/shared/ui/SegmentedControl';
import { Fluency432Session } from './Fluency432Session';
import { ShadowingSession } from './ShadowingSession';
import { SpeakingBlockModal } from './SpeakingBlockModal';

const TOPIC_BANK = [
  'Describe a series episode, movie, or book chapter you enjoyed recently and why.',
  'Tell the story of a typical morning and one thing you want to improve.',
  'Explain how you organize your week when you have many tasks.',
  'Talk about a place you would like to visit and what you would do there.',
];

export type OralPracticeMode = '432' | '321' | 'shadowing';

export interface OralPracticeViewProps {
  initialText?: string;
  initialMode?: OralPracticeMode;
}

export function OralPracticeView({ initialText = '', initialMode }: OralPracticeViewProps) {
  const [mode, setMode] = useState<OralPracticeMode>(
    initialMode ?? (initialText ? 'shadowing' : '432'),
  );
  const [topicIdx, setTopicIdx] = useState(0);
  const [topicText, setTopicText] = useState(initialText || TOPIC_BANK[0]);
  const [blockModalOpen, setBlockModalOpen] = useState(false);

  useEffect(() => {
    if (initialText) {
      setTopicText(initialText);
      setMode(initialMode ?? 'shadowing');
    } else if (initialMode) {
      setMode(initialMode);
    }
  }, [initialText, initialMode]);

  const handleShuffleTopic = () => {
    const nextIdx = (topicIdx + 1) % TOPIC_BANK.length;
    setTopicIdx(nextIdx);
    setTopicText(TOPIC_BANK[nextIdx]);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          value={mode}
          onChange={setMode}
          options={[
            { value: '432', label: 'Hablar con soltura (4-3-2)' },
            { value: '321', label: 'Rondas rápidas (3-2-1)' },
            { value: 'shadowing', label: 'Imitar ritmo por frases cortas' },
          ]}
        />

        <div className="flex items-center gap-2">
          {mode !== 'shadowing' && (
            <Button
              size="sm"
              variant="ghost"
              onClick={handleShuffleTopic}
              iconLeft={<RefreshCw className="w-3.5 h-3.5" strokeWidth={1.5} />}
            >
              Otro tema
            </Button>
          )}
          <Button
            size="sm"
            variant="soft"
            onClick={() => setBlockModalOpen(true)}
            iconLeft={<BookmarkPlus className="w-3.5 h-3.5" strokeWidth={1.5} />}
          >
            Idea donde me trabé
          </Button>
        </div>
      </div>

      {mode !== 'shadowing' ? (
        <Fluency432Session
          mode={mode}
          topicText={topicText}
          onTopicChange={setTopicText}
        />
      ) : (
        <ShadowingSession topicText={topicText} onTopicChange={setTopicText} />
      )}

      <SpeakingBlockModal
        isOpen={blockModalOpen}
        onClose={() => setBlockModalOpen(false)}
      />
    </div>
  );
}
