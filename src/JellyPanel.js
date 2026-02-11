import React from 'react';
import { motion, useMotionValue, useTransform, useSpring, useVelocity, AnimatePresence } from 'framer-motion';

export const JellyPanel = ({ children, style, className, onClose, ...props }) => {
    // --- Jelly Physics ---
    const x = useMotionValue(0);
    const y = useMotionValue(0);

    // Track velocity
    const xVelocity = useVelocity(x);
    const yVelocity = useVelocity(y);

    // Smooth springs for wobble
    const xSkew = useSpring(useTransform(xVelocity, [-1000, 1000], [15, -15]), { stiffness: 400, damping: 40 });
    const ySkew = useSpring(useTransform(yVelocity, [-1000, 1000], [15, -15]), { stiffness: 400, damping: 40 });

    return (
        <AnimatePresence>
            <motion.div
                drag
                dragListener={false}
                dragControls={props.dragControls}
                dragMomentum={false}
                initial={{ scale: 0.8, opacity: 0, y: "-50%", x: "-50%" }}
                animate={{
                    scale: 1,
                    opacity: 1,
                    y: "-50%",
                    x: "-50%",
                    transition: { type: "spring", stiffness: 300, damping: 20 }
                }}
                exit={{ scale: 0.8, opacity: 0, transition: { duration: 0.2 } }}
                whileTap={{ scale: 0.98 }}
                onDragStart={(e) => { e.target.style.cursor = 'grabbing'; }}
                onDragEnd={(e) => { e.target.style.cursor = 'grab'; }}
                style={{
                    position: 'fixed',
                    top: '50%',
                    left: '50%',
                    transform: 'translate(-50%, -50%)', // Default centering
                    zIndex: 2000,
                    cursor: 'grab',
                    // Apply dynamic skew
                    skewX: xSkew,
                    skewY: ySkew,
                    // Pass x/y for velocity tracking
                    x,
                    y,
                    // Merge custom styles
                    ...style,
                }}
                {...props}
            >
                {children}
            </motion.div>
        </AnimatePresence>
    );
};
