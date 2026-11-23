import React from "react";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { UserGender } from "../../types";

export interface GenderIconProps {
  gender: UserGender;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

/**
 * Crisp Mars (male) / Venus (female) SVG glyph for gender selector buttons.
 */
export const GenderIcon: React.FC<GenderIconProps> = ({
  gender,
  size = 15,
  color = "#181715",
  strokeWidth = 2,
}) => {
  if (gender === "female") {
    return (
      <Svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        accessible={false}
      >
        <Circle
          cx={12}
          cy={9.5}
          r={5.5}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Line
          x1={12}
          y1={15}
          x2={12}
          y2={21}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        <Line
          x1={9}
          y1={18.2}
          x2={15}
          y2={18.2}
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      accessible={false}
    >
      <Circle
        cx={10}
        cy={14}
        r={5.5}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Line
        x1={13.9}
        y1={10.1}
        x2={19.5}
        y2={4.5}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      <Polyline
        points="15 4.5 19.5 4.5 19.5 9"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};
