import { Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import { StyledDropdown } from "../../../components/ui/CommonComponents";
import UserAvatar from "../../../components/ui/UserAvatar";
import type { UserProfile } from "../../../types";
import { coveragePicKey } from "../lib/filterCoveragePic";

interface Props {
  card: string;
  members: UserProfile[];
  selected: string;
  onChange: (id: string) => void;
}

export function CoveragePicFilter({ card, members, selected, onChange }: Props) {
  const { t } = useTranslation();
  const everyone = t("dashboard.coverageAllPics");
  const choices = members.flatMap((person) => {
    const id = coveragePicKey(person);
    return id
      ? [{ id, label: person.displayName || person.name || person.username || person.email || id }]
      : [];
  });
  const selectedLabel = choices.find((choice) => choice.id === selected)?.label;
  return (
    <StyledDropdown
      value={selectedLabel ? selected : ""}
      options={[{ id: "", label: everyone }, ...choices]}
      onChange={onChange}
      type="member"
      members={members}
      ariaLabel={t("dashboard.coverageFilterPic", { card, pic: selectedLabel ?? everyone })}
      displayLabel={selectedLabel ?? everyone}
      menuMinWidth={280}
      alignEnd
      polos
      className="shrink-0"
      buttonClassName="size-11 justify-center"
      buttonContent={
        selectedLabel ? (
          <UserAvatar uid={selected} members={members} className="size-6" />
        ) : (
          <Users className="size-4 text-content-muted" aria-hidden="true" />
        )
      }
    />
  );
}
