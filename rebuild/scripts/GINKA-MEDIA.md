# Blog voice publication

Audio is hosted separately in [ginka-voice-data](https://github.com/Zhouhang9527/ginka-voice-data).
The hosted set contains the blog's 123 selected Ogg clips. The production
widget currently references 89 of those clips across its two character forms.

Pages staging uses the immutable media commit and the SHA-256 inventory of **the clips
referenced by the public widget** in `ginka-voice-release.json`. It emits profile URLs for
that commit, and does not add audio bytes to the staged site. Keep old URLs working during
rollout for already deployed pages and cached profiles. For an offline preview, use `--local-voice`.

To select additional clips for the public widget, first verify the dialogue, performance,
and character-form mapping. To review the widget's exact source set, build with the local
voice pack and stage with `--local-voice --voice-export <new-directory>`.
Verify every referenced clip at the new media commit, then update the pin and active
clip hashes together. Staging rejects profiles that refer to different audio bytes.
Do not publish the complete game archive, private manifests, or raw research files.
