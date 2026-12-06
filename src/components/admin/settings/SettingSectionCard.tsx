import type { ComponentChildren, FunctionalComponent } from 'preact';

interface SettingSectionCardProps {
    icon: string;
    title: string;
    description: string;
    animationDelay?: string;
    children: ComponentChildren;
}

const SettingSectionCard: FunctionalComponent<SettingSectionCardProps> = ({
    icon,
    title,
    description,
    animationDelay,
    children,
}) => {
    return (
        <div
            className="card-enhanced p-8 animate-scale-in"
            style={animationDelay ? { animationDelay } : undefined}
        >
            <div className="flex items-center gap-3 mb-8">
                <div className="w-12 h-12 bg-primary/10 rounded-2xl flex items-center justify-center">
                    <span className="material-symbols-outlined text-primary text-xl">
                        {icon}
                    </span>
                </div>
                <div>
                    <h2 className="text-xl font-bold text-text">{title}</h2>
                    <p className="text-sm text-text-secondary">{description}</p>
                </div>
            </div>
            {children}
        </div>
    );
};

export default SettingSectionCard;
