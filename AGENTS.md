# Eng Hub project instructions

When changing a user-facing workflow in the Study Plan, update its built-in
guide in `src/components/StudyHelp.tsx` in the same change. Keep the Arabic and
English instructions aligned with the displayed labels and actual behavior.

For a new user-facing feature, add a bilingual entry to the latest release
in `src/components/ReleaseNotes.tsx`, or start a new release entry when the
previous group is already published. Include where users can find the feature.
