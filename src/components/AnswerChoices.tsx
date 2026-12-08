import type { Choice } from '../lib/guest';

export function AnswerChoices({ questionId, options, selected, onSelect, disabled }: {
  questionId: string;
  options: Choice[];
  selected: string | null;
  onSelect: (optionId: string) => void;
  disabled?: boolean;
}) {
  return <fieldset className="choice-list" aria-labelledby="player-question" disabled={disabled}>
    {options.map((option, position) =>
      <label className="answer-choice" key={option.id}>
        <input type="radio" name={questionId} checked={selected === option.id} onChange={() => onSelect(option.id)} />
        <span className="choice-letter" aria-hidden="true">{String.fromCharCode(65 + position)}</span>
        <span>{option.text}</span>
      </label>
    )}
  </fieldset>;
}
