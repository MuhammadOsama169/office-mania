import { OfficeScene } from '../components/OfficeScene';

interface Props {
  starredNames: Set<string>;
  controlledName: string | null;
  sessionId: string;
  authed: boolean;
  onIdleDisconnect?: () => void;
  onPreempted?: () => void;
}

export function GamePage({
  starredNames,
  controlledName,
  sessionId,
  authed,
  onIdleDisconnect,
  onPreempted,
}: Props) {
  return (
    <OfficeScene
      starredNames={starredNames}
      controlledName={controlledName}
      sessionId={sessionId}
      authed={authed}
      onIdleDisconnect={onIdleDisconnect}
      onPreempted={onPreempted}
    />
  );
}
