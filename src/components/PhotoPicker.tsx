import { UploadImage } from "@walmart/ld-kit";

export default function PhotoPicker({
  label,
  disabled,
  onPhoto,
}: {
  label: string;
  disabled: boolean;
  onPhoto: (file?: File) => Promise<void>;
}) {
  return (
    <fieldset
      className="upload-fieldset"
      disabled={disabled}
      aria-label={label}
    >
      <UploadImage
        label={label}
        subLabel="JPEG, PNG, or WebP"
        photoTip="Photos stay on this device"
        images={[]}
        maxImages={1}
        onChange={(images) => {
          const image = images[0];
          if (image)
            void onPhoto(image.file).finally(() =>
              URL.revokeObjectURL(image.src),
            );
        }}
      />
    </fieldset>
  );
}
