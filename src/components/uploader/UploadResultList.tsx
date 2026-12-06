import type { FunctionalComponent } from 'preact';
import { useState } from 'preact/hooks';
import type { UploadedImageResult } from '~/lib/consts';
import { formatImageLink, LINK_FORMATS } from '~/lib/image-processing';

export interface UploadResultItem {
    success: boolean;
    fileName: string;
    data?: UploadedImageResult;
    message?: string;
    conversionStatus?: 'converted' | 'failed' | 'skipped';
}

export interface UploadResultState {
    success: boolean;
    message: string;
    results: UploadResultItem[];
    error?: boolean;
}

interface UploadResultListProps {
    result: UploadResultState;
}

const UploadResultList: FunctionalComponent<UploadResultListProps> = ({
    result,
}) => {
    const [copyFeedback, setCopyFeedback] = useState<
        Record<string, 'copied' | 'error'>
    >({});

    const handleCopy = async (key: string, textToCopy: string) => {
        try {
            await navigator.clipboard.writeText(textToCopy);
            setCopyFeedback((prev) => ({ ...prev, [key]: 'copied' }));
            setTimeout(() => {
                setCopyFeedback((prev) => {
                    const next = { ...prev };
                    delete next[key];
                    return next;
                });
            }, 1500);
        } catch (err) {
            console.error('Could not copy link:', err);
            setCopyFeedback((prev) => ({ ...prev, [key]: 'error' }));
            setTimeout(() => {
                setCopyFeedback((prev) => {
                    const next = { ...prev };
                    delete next[key];
                    return next;
                });
            }, 2000);
        }
    };

    const statusColor = result.error
        ? 'text-error'
        : result.success
          ? 'text-success'
          : 'text-warning';

    return (
        <div className="card-enhanced p-6 md:p-8 max-w-2xl lg:max-w-4xl mx-auto">
            <h2 className={`text-2xl font-semibold mb-4 ${statusColor}`}>
                {result.error
                    ? '上传出错'
                    : result.success
                      ? '上传成功！'
                      : '部分上传成功'}
            </h2>
            <div id="uploaded-links" className="space-y-4">
                <p className={`mb-4 ${statusColor}`}>{result.message}</p>
                {result.results.map((fileResult, index) => (
                    <div
                        key={`${fileResult.fileName}-${index}`}
                        className={`p-4 border rounded-xl mb-2 ${
                            fileResult.success
                                ? 'border-success/30 bg-success/5'
                                : 'border-error/30 bg-error/5'
                        }`}
                    >
                        <p className="mb-2 break-all font-medium text-text">
                            {`${fileResult.fileName}: ${fileResult.success ? '成功' : '失败'}`}
                            {fileResult.conversionStatus === 'failed' && (
                                <span className="ml-2 text-xs text-warning">
                                    (WebP转换失败)
                                </span>
                            )}
                            {fileResult.conversionStatus === 'converted' && (
                                <span className="ml-2 text-xs text-success">
                                    (已转为WebP)
                                </span>
                            )}
                        </p>

                        {fileResult.success && fileResult.data && (
                            <div className="mt-2 space-y-2">
                                {LINK_FORMATS.map((formatKey) => {
                                    const { label, value } = formatImageLink(
                                        fileResult.data!,
                                        formatKey,
                                    );
                                    const feedbackKey = `${index}-${formatKey}`;
                                    const feedback = copyFeedback[feedbackKey];

                                    return (
                                        <div
                                            key={formatKey}
                                            className="space-y-1"
                                        >
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-semibold text-text-secondary">
                                                    {label}
                                                </span>
                                                {feedback === 'copied' && (
                                                    <span className="text-xs text-success font-medium">
                                                        已复制!
                                                    </span>
                                                )}
                                                {feedback === 'error' && (
                                                    <span className="text-xs text-error font-medium">
                                                        复制失败
                                                    </span>
                                                )}
                                            </div>
                                            <input
                                                type="text"
                                                readOnly
                                                value={value}
                                                className="input-enhanced w-full text-sm font-mono py-2"
                                                onFocus={(e) =>
                                                    (
                                                        e.target as HTMLInputElement
                                                    ).select()
                                                }
                                                onClick={() =>
                                                    handleCopy(
                                                        feedbackKey,
                                                        value,
                                                    )
                                                }
                                            />
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {!fileResult.success && fileResult.message && (
                            <p className="text-sm text-error">
                                原因: {fileResult.message}
                            </p>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
};

export default UploadResultList;
